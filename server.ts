import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import {
  adminUsers,
  answerKeys,
  applicants,
  applications,
  applicationStatusHistory,
  mcqResponses,
  questions,
  recruitmentSettings,
  staffEvaluations,
  writtenResponses,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import { requireAdmin, type AuthRequest } from './src/middleware/auth.ts';
import {
  maskWebhookUrl,
  sendDiscordApplicationWebhook,
  validateDiscordWebhookUrl,
} from './src/server/webhook.ts';
import {
  APPLICATION_STATUSES,
  DAILY_ACTIVE_HOURS,
  getRecommendationTier,
  isValidStaffRole,
  PREFERRED_LANGUAGES,
  PREVIOUS_EXPERIENCE_OPTIONS,
  STAFF_ROLES,
  VOICE_INTERVIEW_OPTIONS,
  type ApplicationStatus,
  type StaffRoleId,
} from './src/shared/roles.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env['PORT'] || 3000);
const VALID_MCQ_OPTIONS = new Set(['A', 'B', 'C', 'D', 'E']);
const ACTIVE_STATUSES = ['Pending', 'Under Review', 'Shortlisted'];

function generateReferenceId(): string {
  const token = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `DI-2026-${token}`;
}

function isRoleEnabled(
  settings: typeof recruitmentSettings.$inferSelect,
  role: StaffRoleId,
): boolean {
  if (!settings.isRecruitmentOpen) return false;
  if (role === 'VC_MODERATOR') return settings.vcModEnabled;
  if (role === 'TICKET_SUPPORT') return settings.ticketSupportEnabled;
  if (role === 'CHAT_MODERATOR') return settings.chatModEnabled;
  return false;
}

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function getSettingsRow() {
  const rows = await db
    .select()
    .from(recruitmentSettings)
    .where(eq(recruitmentSettings.id, 1))
    .limit(1);
  return rows[0];
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // =========================================================================
  // PUBLIC PORTAL ROUTES
  // =========================================================================

  app.get('/api/portal', async (_req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const settings = await getSettingsRow();
      if (!settings) {
        res.status(500).json({ error: 'Portal configuration unavailable.' });
        return;
      }

      res.json({
        isRecruitmentOpen: settings.isRecruitmentOpen,
        rolesEnabled: {
          VC_MODERATOR: settings.vcModEnabled,
          TICKET_SUPPORT: settings.ticketSupportEnabled,
          CHAT_MODERATOR: settings.chatModEnabled,
        },
        requirements: settings.requirements,
        instructions: settings.instructions,
        updatedAt: settings.updatedAt,
      });
    } catch (error) {
      console.error('Failed to load portal settings:', error);
      res.status(500).json({ error: 'Unable to load recruitment portal configuration.' });
    }
  });

  app.get('/api/questions/:role', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const roleParam = req.params['role'];
      if (!isValidStaffRole(roleParam)) {
        res.status(400).json({ error: 'Invalid staff position requested.' });
        return;
      }

      const settings = await getSettingsRow();
      if (!settings || !isRoleEnabled(settings, roleParam)) {
        res.status(403).json({
          error: 'Applications for this position are currently closed.',
        });
        return;
      }

      // Explicitly project only public columns — never select or expose answerKeys
      const roleQuestions = await db
        .select({
          id: questions.id,
          code: questions.code,
          role: questions.role,
          questionType: questions.questionType,
          sortOrder: questions.sortOrder,
          prompt: questions.prompt,
          options: questions.options,
        })
        .from(questions)
        .where(eq(questions.role, roleParam))
        .orderBy(asc(questions.sortOrder));

      res.json({ role: roleParam, questions: roleQuestions });
    } catch (error) {
      console.error('Failed to load role questions:', error);
      res.status(500).json({ error: 'Unable to load questionnaire.' });
    }
  });

  app.get('/api/applications/status', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const referenceId = String(req.query['referenceId'] || '').trim().toUpperCase();
      const discordUserId = String(req.query['discordUserId'] || '').trim();

      if (!referenceId || !discordUserId) {
        res.status(400).json({ error: 'Both Reference ID and Discord User ID are required.' });
        return;
      }

      const found = await db
        .select({
          referenceId: applications.referenceId,
          role: applications.role,
          status: applications.status,
          submittedAt: applications.submittedAt,
          updatedAt: applications.updatedAt,
        })
        .from(applications)
        .innerJoin(applicants, eq(applications.applicantId, applicants.id))
        .where(
          and(
            eq(applications.referenceId, referenceId),
            eq(applicants.discordUserId, discordUserId),
          ),
        )
        .limit(1);

      if (found.length === 0) {
        res.status(404).json({
          error: 'No matching application found. Verify your Reference ID and Discord User ID.',
        });
        return;
      }

      const row = found[0];
      const roleTitle = isValidStaffRole(row.role) ? STAFF_ROLES[row.role].title : row.role;
      res.json({
        referenceId: row.referenceId,
        role: row.role,
        roleTitle,
        status: row.status === 'Pending' ? 'Pending Review' : row.status,
        submittedAt: row.submittedAt,
        updatedAt: row.updatedAt,
      });
    } catch (error) {
      console.error('Status lookup failed:', error);
      res.status(500).json({ error: 'Unable to look up application status.' });
    }
  });

  app.post('/api/applications', async (req: Request, res: Response) => {
    try {
      await ensureSeeded();
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: 'Invalid submission payload.' });
        return;
      }

      const settings = await getSettingsRow();
      if (!settings || !settings.isRecruitmentOpen) {
        res.status(403).json({
          error: 'STAFF RECRUITMENT IS CURRENTLY CLOSED. Please check back later.',
        });
        return;
      }

      const role = body['role'];
      if (!isValidStaffRole(role)) {
        res.status(400).json({ error: 'Please select a valid staff position.' });
        return;
      }

      if (!isRoleEnabled(settings, role)) {
        res.status(403).json({
          error: `Applications for ${STAFF_ROLES[role].title} are currently closed.`,
        });
        return;
      }

      const personal = body['personalInfo'] as Record<string, unknown> | undefined;
      if (!personal || typeof personal !== 'object') {
        res.status(400).json({ error: 'Personal information is required.' });
        return;
      }

      const discordUsername = String(personal['discordUsername'] ?? '').trim();
      const discordUserId = String(personal['discordUserId'] ?? '').trim();
      const ageNum = Number(personal['age']);
      const preferredLanguage = String(personal['preferredLanguage'] ?? '').trim();
      const dailyActiveHours = String(personal['dailyActiveHours'] ?? '').trim();
      const timezone = String(personal['timezone'] ?? 'Asia/Kolkata').trim();
      const voiceInterviewAvailable = String(personal['voiceInterviewAvailable'] ?? '').trim();
      const previousExperience = String(personal['previousExperience'] ?? '').trim();

      if (discordUsername.length < 2 || discordUsername.length > 64) {
        res.status(400).json({ error: 'Discord Username must be between 2 and 64 characters.' });
        return;
      }

      if (!/^\d{15,22}$/.test(discordUserId)) {
        res.status(400).json({
          error: 'Discord User ID must be a valid numeric Discord ID (15–22 digits).',
        });
        return;
      }

      if (!Number.isInteger(ageNum) || ageNum < 16 || ageNum > 99) {
        res.status(400).json({
          error: 'Applicants must be at least 16 years old (valid age 16–99).',
        });
        return;
      }

      if (!(PREFERRED_LANGUAGES as readonly string[]).includes(preferredLanguage)) {
        res.status(400).json({ error: 'Please select a valid preferred interview language.' });
        return;
      }

      if (!(DAILY_ACTIVE_HOURS as readonly string[]).includes(dailyActiveHours)) {
        res.status(400).json({ error: 'Please select valid daily active hours.' });
        return;
      }

      if (!timezone || timezone.length > 80) {
        res.status(400).json({ error: 'Please provide a valid timezone.' });
        return;
      }

      if (!(VOICE_INTERVIEW_OPTIONS as readonly string[]).includes(voiceInterviewAvailable)) {
        res.status(400).json({ error: 'Please specify voice interview availability.' });
        return;
      }

      if (!(PREVIOUS_EXPERIENCE_OPTIONS as readonly string[]).includes(previousExperience)) {
        res.status(400).json({ error: 'Please select your previous staff experience.' });
        return;
      }

      const agreements = body['agreements'] as Record<string, unknown> | undefined;
      if (
        !agreements ||
        agreements['genuine'] !== true ||
        agreements['terms'] !== true ||
        agreements['noAsking'] !== true ||
        agreements['rejectionRule'] !== true
      ) {
        res.status(400).json({
          error: 'All four mandatory declarations and Terms & Conditions must be accepted.',
        });
        return;
      }

      // Duplicate active application check
      const duplicateCheck = await db
        .select({
          id: applications.id,
          referenceId: applications.referenceId,
        })
        .from(applications)
        .innerJoin(applicants, eq(applications.applicantId, applicants.id))
        .where(
          and(
            eq(applicants.discordUserId, discordUserId),
            eq(applications.role, role),
            inArray(applications.status, ACTIVE_STATUSES),
          ),
        )
        .limit(1);

      if (duplicateCheck.length > 0) {
        res.status(409).json({
          error: `You already have an active ${STAFF_ROLES[role].title} application (${duplicateCheck[0].referenceId}) awaiting staff review.`,
        });
        return;
      }

      // Load authoritative questions + answer keys on server
      const roleQuestions = await db
        .select({
          id: questions.id,
          code: questions.code,
          questionType: questions.questionType,
          sortOrder: questions.sortOrder,
          correctOption: answerKeys.correctOption,
        })
        .from(questions)
        .leftJoin(answerKeys, eq(questions.id, answerKeys.questionId))
        .where(eq(questions.role, role))
        .orderBy(asc(questions.sortOrder));

      const mcqQuestions = roleQuestions.filter((q) => q.questionType === 'MCQ');
      const writtenQuestions = roleQuestions.filter((q) => q.questionType === 'WRITTEN');

      if (mcqQuestions.length !== 5 || writtenQuestions.length !== 5) {
        res.status(500).json({ error: 'Questionnaire configuration error on server.' });
        return;
      }

      const mcqAnswersInput = body['mcqAnswers'] as Record<string, unknown> | undefined;
      const writtenAnswersInput = body['writtenAnswers'] as Record<string, unknown> | undefined;

      if (!mcqAnswersInput || typeof mcqAnswersInput !== 'object') {
        res.status(400).json({ error: 'All 5 MCQ answers are required.' });
        return;
      }

      if (!writtenAnswersInput || typeof writtenAnswersInput !== 'object') {
        res.status(400).json({ error: 'All 5 written answers are required.' });
        return;
      }

      const scoredMcqs: Array<{
        questionId: number;
        selectedOption: string;
        isCorrect: boolean;
        marksAwarded: number;
      }> = [];

      let mcqScore = 0;

      for (const q of mcqQuestions) {
        const selectedRaw = mcqAnswersInput[String(q.id)] ?? mcqAnswersInput[q.code];
        const selected = String(selectedRaw ?? '').trim().toUpperCase();
        if (!VALID_MCQ_OPTIONS.has(selected)) {
          res.status(400).json({
            error: `Please select an option (A–E) for MCQ #${q.sortOrder}.`,
          });
          return;
        }
        const isCorrect = q.correctOption === selected;
        const marksAwarded = isCorrect ? 5 : 0;
        mcqScore += marksAwarded;
        scoredMcqs.push({
          questionId: q.id,
          selectedOption: selected,
          isCorrect,
          marksAwarded,
        });
      }

      const preparedWritten: Array<{
        questionId: number;
        answerText: string;
      }> = [];

      for (const q of writtenQuestions) {
        const answerRaw = writtenAnswersInput[String(q.id)] ?? writtenAnswersInput[q.code];
        const answerText = String(answerRaw ?? '').trim();
        if (answerText.length < 5 || answerText.length > 4000) {
          res.status(400).json({
            error: `Written answer for Question #${q.sortOrder} must be between 5 and 4000 characters.`,
          });
          return;
        }
        preparedWritten.push({
          questionId: q.id,
          answerText,
        });
      }

      let referenceId = generateReferenceId();
      const existingRef = await db
        .select({ id: applications.id })
        .from(applications)
        .where(eq(applications.referenceId, referenceId))
        .limit(1);
      if (existingRef.length > 0) {
        referenceId = generateReferenceId();
      }

      const createdApp = await db.transaction(async (tx) => {
        const [applicant] = await tx
          .insert(applicants)
          .values({
            discordUsername,
            discordUserId,
            age: ageNum,
            preferredLanguage,
            dailyActiveHours,
            timezone,
            voiceInterviewAvailable,
            previousExperience,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: applicants.discordUserId,
            set: {
              discordUsername,
              age: ageNum,
              preferredLanguage,
              dailyActiveHours,
              timezone,
              voiceInterviewAvailable,
              previousExperience,
              updatedAt: new Date(),
            },
          })
          .returning();

        const [application] = await tx
          .insert(applications)
          .values({
            referenceId,
            applicantId: applicant.id,
            role,
            status: 'Pending',
            mcqScore,
            writtenScore: 0,
            totalScore: mcqScore,
            agreedGenuine: true,
            agreedTerms: true,
            agreedNoAsking: true,
            agreedRejectionRule: true,
          })
          .returning();

        await tx.insert(mcqResponses).values(
          scoredMcqs.map((item) => ({
            applicationId: application.id,
            questionId: item.questionId,
            selectedOption: item.selectedOption,
            isCorrect: item.isCorrect,
            marksAwarded: item.marksAwarded,
          })),
        );

        await tx.insert(writtenResponses).values(
          preparedWritten.map((item) => ({
            applicationId: application.id,
            questionId: item.questionId,
            answerText: item.answerText,
            marksAwarded: 0,
            adminComment: '',
          })),
        );

        await tx.insert(staffEvaluations).values({
          applicationId: application.id,
          evaluatorEmail: '',
          privateNotes: '',
          recommendationTier: getRecommendationTier(mcqScore),
        });

        await tx.insert(applicationStatusHistory).values({
          applicationId: application.id,
          previousStatus: null,
          newStatus: 'Pending',
          changedByEmail: 'system',
          note: 'Application submitted via Deadline | Indian Recruitment Portal.',
        });

        return application;
      });

      // Dispatch Discord webhook without blocking confirmation on external errors
      void sendDiscordApplicationWebhook(settings.discordWebhookUrl, {
        discordUsername,
        discordUserId,
        roleTitle: STAFF_ROLES[role].title,
        referenceId: createdApp.referenceId,
        mcqScore: createdApp.mcqScore,
      }).then((result) => {
        if (!result.sent && result.error) {
          console.warn('Discord webhook notification failed:', result.error);
        }
      });

      res.status(201).json({
        referenceId: createdApp.referenceId,
        discordUsername,
        discordUserId,
        role,
        roleTitle: STAFF_ROLES[role].title,
        submittedAt: createdApp.submittedAt,
        mcqScore: createdApp.mcqScore,
        status: 'Pending Review',
      });
    } catch (error) {
      console.error('Failed to submit application:', error);
      res.status(500).json({ error: 'Unable to submit application. Please try again.' });
    }
  });

  // =========================================================================
  // PROTECTED ADMIN ROUTES (Firebase ID Token + Server-Side RBAC)
  // =========================================================================

  app.get('/api/admin/me', async (req: AuthRequest, res: Response, next) => {
    try {
      await ensureSeeded();
      next();
    } catch (error) {
      console.error('Seed check error:', error);
      res.status(500).json({ error: 'Database initialization failed.' });
    }
  }, requireAdmin, (req: AuthRequest, res: Response) => {
    res.json({
      admin: {
        id: req.adminRecord!.id,
        email: req.adminRecord!.email,
        displayName: req.adminRecord!.displayName,
        role: req.adminRecord!.role,
      },
    });
  });

  app.get('/api/admin/overview', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const allApps = await db
        .select({
          role: applications.role,
          status: applications.status,
          totalScore: applications.totalScore,
        })
        .from(applications);

      const summary = {
        total: allApps.length,
        vcModerator: allApps.filter((a) => a.role === 'VC_MODERATOR').length,
        ticketSupport: allApps.filter((a) => a.role === 'TICKET_SUPPORT').length,
        chatModerator: allApps.filter((a) => a.role === 'CHAT_MODERATOR').length,
        pending: allApps.filter((a) => a.status === 'Pending').length,
        underReview: allApps.filter((a) => a.status === 'Under Review').length,
        shortlisted: allApps.filter((a) => a.status === 'Shortlisted').length,
        accepted: allApps.filter((a) => a.status === 'Accepted').length,
        declined: allApps.filter((a) => a.status === 'Declined').length,
      };

      res.json({ summary });
    } catch (error) {
      console.error('Admin overview failed:', error);
      res.status(500).json({ error: 'Failed to load dashboard summary.' });
    }
  });

  app.get('/api/admin/applications', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const search = String(req.query['search'] || '').trim();
      const roleFilter = String(req.query['role'] || '').trim();
      const statusFilter = String(req.query['status'] || '').trim();

      const conditions = [];
      if (roleFilter && isValidStaffRole(roleFilter)) {
        conditions.push(eq(applications.role, roleFilter));
      }
      if (
        statusFilter &&
        (APPLICATION_STATUSES as readonly string[]).includes(statusFilter)
      ) {
        conditions.push(eq(applications.status, statusFilter));
      }
      if (search) {
        const pattern = `%${search.toLowerCase()}%`;
        conditions.push(
          or(
            sql`lower(${applicants.discordUsername}) like ${pattern}`,
            sql`lower(${applicants.discordUserId}) like ${pattern}`,
            sql`lower(${applications.referenceId}) like ${pattern}`,
          ),
        );
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const rows = await db
        .select({
          id: applications.id,
          referenceId: applications.referenceId,
          role: applications.role,
          status: applications.status,
          mcqScore: applications.mcqScore,
          writtenScore: applications.writtenScore,
          totalScore: applications.totalScore,
          submittedAt: applications.submittedAt,
          updatedAt: applications.updatedAt,
          discordUsername: applicants.discordUsername,
          discordUserId: applicants.discordUserId,
          age: applicants.age,
          preferredLanguage: applicants.preferredLanguage,
          dailyActiveHours: applicants.dailyActiveHours,
          previousExperience: applicants.previousExperience,
          recommendationTier: staffEvaluations.recommendationTier,
        })
        .from(applications)
        .innerJoin(applicants, eq(applications.applicantId, applicants.id))
        .leftJoin(staffEvaluations, eq(applications.id, staffEvaluations.applicationId))
        .where(whereClause)
        .orderBy(desc(applications.submittedAt))
        .limit(200);

      res.json({ applications: rows });
    } catch (error) {
      console.error('Admin applications list failed:', error);
      res.status(500).json({ error: 'Failed to load applications.' });
    }
  });

  app.get('/api/admin/applications/export/csv', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const roleFilter = String(req.query['role'] || '').trim();
      const statusFilter = String(req.query['status'] || '').trim();

      const conditions = [];
      if (roleFilter && isValidStaffRole(roleFilter)) {
        conditions.push(eq(applications.role, roleFilter));
      }
      if (
        statusFilter &&
        (APPLICATION_STATUSES as readonly string[]).includes(statusFilter)
      ) {
        conditions.push(eq(applications.status, statusFilter));
      }

      const rows = await db
        .select({
          referenceId: applications.referenceId,
          discordUsername: applicants.discordUsername,
          discordUserId: applicants.discordUserId,
          age: applicants.age,
          role: applications.role,
          status: applications.status,
          mcqScore: applications.mcqScore,
          writtenScore: applications.writtenScore,
          totalScore: applications.totalScore,
          recommendationTier: staffEvaluations.recommendationTier,
          preferredLanguage: applicants.preferredLanguage,
          dailyActiveHours: applicants.dailyActiveHours,
          timezone: applicants.timezone,
          voiceInterviewAvailable: applicants.voiceInterviewAvailable,
          previousExperience: applicants.previousExperience,
          submittedAt: applications.submittedAt,
        })
        .from(applications)
        .innerJoin(applicants, eq(applications.applicantId, applicants.id))
        .leftJoin(staffEvaluations, eq(applications.id, staffEvaluations.applicationId))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(applications.submittedAt));

      const header = [
        'Reference ID',
        'Discord Username',
        'Discord User ID',
        'Age',
        'Position',
        'Status',
        'MCQ Score (/25)',
        'Written Score (/25)',
        'Total Score (/50)',
        'Recommendation Tier',
        'Preferred Language',
        'Daily Active Hours',
        'Timezone',
        'Voice Interview Available',
        'Previous Experience',
        'Submitted At',
      ]
        .map(csvCell)
        .join(',');

      const lines = rows.map((row) =>
        [
          row.referenceId,
          row.discordUsername,
          row.discordUserId,
          row.age,
          isValidStaffRole(row.role) ? STAFF_ROLES[row.role].title : row.role,
          row.status,
          row.mcqScore,
          row.writtenScore,
          row.totalScore,
          row.recommendationTier || getRecommendationTier(row.totalScore),
          row.preferredLanguage,
          row.dailyActiveHours,
          row.timezone,
          row.voiceInterviewAvailable,
          row.previousExperience,
          row.submittedAt.toISOString(),
        ]
          .map(csvCell)
          .join(','),
      );

      const csvBody = [header, ...lines].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="deadline-indian-applications-${new Date().toISOString().slice(0, 10)}.csv"`,
      );
      res.send(csvBody);
    } catch (error) {
      console.error('CSV export failed:', error);
      res.status(500).json({ error: 'Failed to export CSV.' });
    }
  });

  app.get('/api/admin/applications/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const appId = Number(req.params['id']);
      if (!Number.isInteger(appId) || appId <= 0) {
        res.status(400).json({ error: 'Invalid application ID.' });
        return;
      }

      const appRows = await db
        .select({
          application: applications,
          applicant: applicants,
          evaluation: staffEvaluations,
        })
        .from(applications)
        .innerJoin(applicants, eq(applications.applicantId, applicants.id))
        .leftJoin(staffEvaluations, eq(applications.id, staffEvaluations.applicationId))
        .where(eq(applications.id, appId))
        .limit(1);

      if (appRows.length === 0) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const { application, applicant, evaluation } = appRows[0];

      const mcqRows = await db
        .select({
          responseId: mcqResponses.id,
          questionId: questions.id,
          sortOrder: questions.sortOrder,
          prompt: questions.prompt,
          options: questions.options,
          selectedOption: mcqResponses.selectedOption,
          correctOption: answerKeys.correctOption,
          isCorrect: mcqResponses.isCorrect,
          marksAwarded: mcqResponses.marksAwarded,
        })
        .from(mcqResponses)
        .innerJoin(questions, eq(mcqResponses.questionId, questions.id))
        .leftJoin(answerKeys, eq(questions.id, answerKeys.questionId))
        .where(eq(mcqResponses.applicationId, appId))
        .orderBy(asc(questions.sortOrder));

      const writtenRows = await db
        .select({
          responseId: writtenResponses.id,
          questionId: questions.id,
          sortOrder: questions.sortOrder,
          prompt: questions.prompt,
          answerText: writtenResponses.answerText,
          marksAwarded: writtenResponses.marksAwarded,
          adminComment: writtenResponses.adminComment,
        })
        .from(writtenResponses)
        .innerJoin(questions, eq(writtenResponses.questionId, questions.id))
        .where(eq(writtenResponses.applicationId, appId))
        .orderBy(asc(questions.sortOrder));

      const historyRows = await db
        .select()
        .from(applicationStatusHistory)
        .where(eq(applicationStatusHistory.applicationId, appId))
        .orderBy(desc(applicationStatusHistory.createdAt));

      res.json({
        application,
        applicant,
        evaluation: evaluation ?? {
          applicationId: application.id,
          evaluatorEmail: '',
          privateNotes: '',
          recommendationTier: getRecommendationTier(application.totalScore),
          updatedAt: application.updatedAt,
        },
        mcqResponses: mcqRows,
        writtenResponses: writtenRows,
        statusHistory: historyRows,
      });
    } catch (error) {
      console.error('Failed to fetch application details:', error);
      res.status(500).json({ error: 'Unable to load application details.' });
    }
  });

  app.patch('/api/admin/applications/:id/evaluate', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const appId = Number(req.params['id']);
      if (!Number.isInteger(appId) || appId <= 0) {
        res.status(400).json({ error: 'Invalid application ID.' });
        return;
      }

      const body = req.body as {
        writtenGrades?: Array<{ responseId: number; marksAwarded: number; adminComment?: string }>;
        privateNotes?: string;
      };

      const writtenGrades = Array.isArray(body?.writtenGrades) ? body.writtenGrades : [];
      const privateNotes = String(body?.privateNotes ?? '').slice(0, 5000);

      const existingApp = await db
        .select()
        .from(applications)
        .where(eq(applications.id, appId))
        .limit(1);

      if (existingApp.length === 0) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      for (const item of writtenGrades) {
        const marks = Number(item.marksAwarded);
        if (!Number.isInteger(marks) || marks < 0 || marks > 5) {
          res.status(400).json({
            error: 'Each written answer score must be a whole number from 0 to 5.',
          });
          return;
        }
      }

      const updated = await db.transaction(async (tx) => {
        for (const item of writtenGrades) {
          await tx
            .update(writtenResponses)
            .set({
              marksAwarded: Number(item.marksAwarded),
              adminComment: String(item.adminComment ?? '').slice(0, 1000),
            })
            .where(
              and(
                eq(writtenResponses.id, Number(item.responseId)),
                eq(writtenResponses.applicationId, appId),
              ),
            );
        }

        const allWritten = await tx
          .select({ marksAwarded: writtenResponses.marksAwarded })
          .from(writtenResponses)
          .where(eq(writtenResponses.applicationId, appId));

        const writtenScore = allWritten.reduce((acc, r) => acc + r.marksAwarded, 0);
        const totalScore = existingApp[0].mcqScore + writtenScore;
        const recommendationTier = getRecommendationTier(totalScore);

        const [updatedApp] = await tx
          .update(applications)
          .set({
            writtenScore,
            totalScore,
            updatedAt: new Date(),
          })
          .where(eq(applications.id, appId))
          .returning();

        const [updatedEval] = await tx
          .insert(staffEvaluations)
          .values({
            applicationId: appId,
            evaluatorAdminId: req.adminRecord!.id,
            evaluatorEmail: req.adminRecord!.email,
            privateNotes,
            recommendationTier,
            updatedAt: new Date(),
          })
          .onConflictDoUpdate({
            target: staffEvaluations.applicationId,
            set: {
              evaluatorAdminId: req.adminRecord!.id,
              evaluatorEmail: req.adminRecord!.email,
              privateNotes,
              recommendationTier,
              updatedAt: new Date(),
            },
          })
          .returning();

        return { updatedApp, updatedEval };
      });

      res.json({
        application: updated.updatedApp,
        evaluation: updated.updatedEval,
      });
    } catch (error) {
      console.error('Failed to save evaluation:', error);
      res.status(500).json({ error: 'Unable to save evaluation scores.' });
    }
  });

  app.patch('/api/admin/applications/:id/status', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const appId = Number(req.params['id']);
      if (!Number.isInteger(appId) || appId <= 0) {
        res.status(400).json({ error: 'Invalid application ID.' });
        return;
      }

      const newStatus = String(req.body?.status ?? '').trim() as ApplicationStatus;
      const note = String(req.body?.note ?? '').trim().slice(0, 1000);

      if (!(APPLICATION_STATUSES as readonly string[]).includes(newStatus)) {
        res.status(400).json({ error: 'Invalid application status value.' });
        return;
      }

      const existingRows = await db
        .select()
        .from(applications)
        .where(eq(applications.id, appId))
        .limit(1);

      if (existingRows.length === 0) {
        res.status(404).json({ error: 'Application not found.' });
        return;
      }

      const previousStatus = existingRows[0].status;

      const result = await db.transaction(async (tx) => {
        const [updatedApp] = await tx
          .update(applications)
          .set({
            status: newStatus,
            updatedAt: new Date(),
          })
          .where(eq(applications.id, appId))
          .returning();

        await tx.insert(applicationStatusHistory).values({
          applicationId: appId,
          previousStatus,
          newStatus,
          changedByEmail: req.adminRecord!.email,
          note: note || `Status changed from ${previousStatus} to ${newStatus}.`,
        });

        const history = await tx
          .select()
          .from(applicationStatusHistory)
          .where(eq(applicationStatusHistory.applicationId, appId))
          .orderBy(desc(applicationStatusHistory.createdAt));

        return { updatedApp, history };
      });

      res.json({
        application: result.updatedApp,
        statusHistory: result.history,
      });
    } catch (error) {
      console.error('Status update failed:', error);
      res.status(500).json({ error: 'Unable to update application status.' });
    }
  });

  app.get('/api/admin/settings', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const settings = await getSettingsRow();
      const admins = await db
        .select({
          id: adminUsers.id,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          role: adminUsers.role,
          isActive: adminUsers.isActive,
          lastLoginAt: adminUsers.lastLoginAt,
          createdAt: adminUsers.createdAt,
        })
        .from(adminUsers)
        .orderBy(asc(adminUsers.id));

      res.json({
        settings: settings
          ? {
              isRecruitmentOpen: settings.isRecruitmentOpen,
              vcModEnabled: settings.vcModEnabled,
              ticketSupportEnabled: settings.ticketSupportEnabled,
              chatModEnabled: settings.chatModEnabled,
              requirements: settings.requirements,
              instructions: settings.instructions,
              hasWebhookConfigured: Boolean(
                settings.discordWebhookUrl || process.env['DISCORD_WEBHOOK_URL'],
              ),
              webhookPreview: maskWebhookUrl(
                settings.discordWebhookUrl || process.env['DISCORD_WEBHOOK_URL'] || '',
              ),
              updatedAt: settings.updatedAt,
            }
          : null,
        admins,
      });
    } catch (error) {
      console.error('Failed to load admin settings:', error);
      res.status(500).json({ error: 'Unable to load admin settings.' });
    }
  });

  app.patch('/api/admin/settings', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const existing = await getSettingsRow();
      if (!existing) {
        res.status(500).json({ error: 'Settings record missing.' });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const isRecruitmentOpen =
        typeof body['isRecruitmentOpen'] === 'boolean'
          ? body['isRecruitmentOpen']
          : existing.isRecruitmentOpen;
      const vcModEnabled =
        typeof body['vcModEnabled'] === 'boolean'
          ? body['vcModEnabled']
          : existing.vcModEnabled;
      const ticketSupportEnabled =
        typeof body['ticketSupportEnabled'] === 'boolean'
          ? body['ticketSupportEnabled']
          : existing.ticketSupportEnabled;
      const chatModEnabled =
        typeof body['chatModEnabled'] === 'boolean'
          ? body['chatModEnabled']
          : existing.chatModEnabled;

      let requirements = existing.requirements;
      if (Array.isArray(body['requirements'])) {
        const cleaned = body['requirements']
          .map((item) => String(item ?? '').trim())
          .filter((item) => item.length > 0 && item.length <= 300);
        if (cleaned.length > 0) {
          requirements = cleaned.slice(0, 25);
        }
      }

      const instructions =
        typeof body['instructions'] === 'string' && body['instructions'].trim()
          ? body['instructions'].trim().slice(0, 2000)
          : existing.instructions;

      let discordWebhookUrl = existing.discordWebhookUrl;
      if (typeof body['discordWebhookUrl'] === 'string') {
        const check = validateDiscordWebhookUrl(body['discordWebhookUrl']);
        if (!check.valid) {
          res.status(400).json({ error: check.error });
          return;
        }
        discordWebhookUrl = check.normalized;
      }

      const [updated] = await db
        .update(recruitmentSettings)
        .set({
          isRecruitmentOpen,
          vcModEnabled,
          ticketSupportEnabled,
          chatModEnabled,
          requirements,
          instructions,
          discordWebhookUrl,
          updatedAt: new Date(),
        })
        .where(eq(recruitmentSettings.id, 1))
        .returning();

      res.json({
        settings: {
          isRecruitmentOpen: updated.isRecruitmentOpen,
          vcModEnabled: updated.vcModEnabled,
          ticketSupportEnabled: updated.ticketSupportEnabled,
          chatModEnabled: updated.chatModEnabled,
          requirements: updated.requirements,
          instructions: updated.instructions,
          hasWebhookConfigured: Boolean(
            updated.discordWebhookUrl || process.env['DISCORD_WEBHOOK_URL'],
          ),
          webhookPreview: maskWebhookUrl(
            updated.discordWebhookUrl || process.env['DISCORD_WEBHOOK_URL'] || '',
          ),
          updatedAt: updated.updatedAt,
        },
      });
    } catch (error) {
      console.error('Failed to update settings:', error);
      res.status(500).json({ error: 'Unable to update recruitment settings.' });
    }
  });

  app.post('/api/admin/settings/test-webhook', requireAdmin, async (_req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      const settings = await getSettingsRow();
      const result = await sendDiscordApplicationWebhook(settings?.discordWebhookUrl || '', {
        discordUsername: 'TestApplicant#0001',
        discordUserId: '100000000000000000',
        roleTitle: 'VC Moderator',
        referenceId: 'DI-2026-TEST01',
        mcqScore: 25,
        isTest: true,
      });

      if (!result.sent) {
        res.status(400).json({
          error:
            result.error ||
            'No Discord Webhook URL is configured. Save a valid Discord Webhook URL first.',
        });
        return;
      }

      res.json({ ok: true });
    } catch (error) {
      console.error('Test webhook failed:', error);
      res.status(500).json({ error: 'Failed to send test Discord webhook.' });
    }
  });

  app.post('/api/admin/admins', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      if (req.adminRecord!.role !== 'super_admin') {
        res.status(403).json({ error: 'Only lead administrators can add staff admins.' });
        return;
      }

      const email = String(req.body?.email ?? '').trim().toLowerCase();
      const displayName = String(req.body?.displayName ?? '').trim().slice(0, 80);

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address.' });
        return;
      }

      const [created] = await db
        .insert(adminUsers)
        .values({
          email,
          displayName: displayName || email.split('@')[0],
          role: 'admin',
          isActive: true,
        })
        .onConflictDoUpdate({
          target: adminUsers.email,
          set: {
            isActive: true,
            displayName: displayName || email.split('@')[0],
          },
        })
        .returning({
          id: adminUsers.id,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          role: adminUsers.role,
          isActive: adminUsers.isActive,
          lastLoginAt: adminUsers.lastLoginAt,
          createdAt: adminUsers.createdAt,
        });

      res.status(201).json({ admin: created });
    } catch (error) {
      console.error('Failed to add admin:', error);
      res.status(500).json({ error: 'Unable to add administrator.' });
    }
  });

  app.patch('/api/admin/admins/:id', requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
      await ensureSeeded();
      if (req.adminRecord!.role !== 'super_admin') {
        res.status(403).json({ error: 'Only lead administrators can modify admin access.' });
        return;
      }

      const targetId = Number(req.params['id']);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        res.status(400).json({ error: 'Invalid admin ID.' });
        return;
      }

      if (targetId === req.adminRecord!.id) {
        res.status(400).json({ error: 'You cannot deactivate your own admin access.' });
        return;
      }

      const isActive = Boolean(req.body?.isActive);
      const [updated] = await db
        .update(adminUsers)
        .set({ isActive })
        .where(eq(adminUsers.id, targetId))
        .returning({
          id: adminUsers.id,
          email: adminUsers.email,
          displayName: adminUsers.displayName,
          role: adminUsers.role,
          isActive: adminUsers.isActive,
          lastLoginAt: adminUsers.lastLoginAt,
          createdAt: adminUsers.createdAt,
        });

      if (!updated) {
        res.status(404).json({ error: 'Administrator not found.' });
        return;
      }

      res.json({ admin: updated });
    } catch (error) {
      console.error('Failed to update admin:', error);
      res.status(500).json({ error: 'Unable to update administrator.' });
    }
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE OR PRODUCTION STATIC SERVING
  // =========================================================================

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*path}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Deadline | Indian Staff Portal running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
