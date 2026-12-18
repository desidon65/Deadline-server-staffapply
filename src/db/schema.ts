import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export interface McqOption {
  key: 'A' | 'B' | 'C' | 'D' | 'E';
  text: string;
}

export const applicants = pgTable('applicants', {
  id: serial('id').primaryKey(),
  discordUsername: text('discord_username').notNull(),
  discordUserId: text('discord_user_id').notNull().unique(),
  age: integer('age').notNull(),
  preferredLanguage: text('preferred_language').notNull(),
  dailyActiveHours: text('daily_active_hours').notNull(),
  timezone: text('timezone').notNull(),
  voiceInterviewAvailable: text('voice_interview_available').notNull(),
  previousExperience: text('previous_experience').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const applications = pgTable('applications', {
  id: serial('id').primaryKey(),
  referenceId: text('reference_id').notNull().unique(),
  applicantId: integer('applicant_id')
    .references(() => applicants.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // 'VC_MODERATOR' | 'TICKET_SUPPORT' | 'CHAT_MODERATOR'
  status: text('status').notNull().default('Pending'), // 'Pending' | 'Under Review' | 'Shortlisted' | 'Accepted' | 'Declined'
  mcqScore: integer('mcq_score').notNull().default(0),
  writtenScore: integer('written_score').notNull().default(0),
  totalScore: integer('total_score').notNull().default(0),
  agreedGenuine: boolean('agreed_genuine').notNull().default(true),
  agreedTerms: boolean('agreed_terms').notNull().default(true),
  agreedNoAsking: boolean('agreed_no_asking').notNull().default(true),
  agreedRejectionRule: boolean('agreed_rejection_rule').notNull().default(true),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const questions = pgTable('questions', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  role: text('role').notNull(), // 'VC_MODERATOR' | 'TICKET_SUPPORT' | 'CHAT_MODERATOR'
  questionType: text('question_type').notNull(), // 'MCQ' | 'WRITTEN'
  sortOrder: integer('sort_order').notNull(),
  prompt: text('prompt').notNull(),
  options: jsonb('options').$type<McqOption[] | null>(),
});

export const answerKeys = pgTable('answer_keys', {
  id: serial('id').primaryKey(),
  questionId: integer('question_id')
    .references(() => questions.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  correctOption: text('correct_option').notNull(), // 'A' | 'B' | 'C' | 'D' | 'E'
});

export const mcqResponses = pgTable(
  'mcq_responses',
  {
    id: serial('id').primaryKey(),
    applicationId: integer('application_id')
      .references(() => applications.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    selectedOption: text('selected_option').notNull(),
    isCorrect: boolean('is_correct').notNull(),
    marksAwarded: integer('marks_awarded').notNull(),
  },
  (table) => [
    uniqueIndex('mcq_responses_app_question_idx').on(
      table.applicationId,
      table.questionId,
    ),
  ],
);

export const writtenResponses = pgTable(
  'written_responses',
  {
    id: serial('id').primaryKey(),
    applicationId: integer('application_id')
      .references(() => applications.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => questions.id, { onDelete: 'cascade' })
      .notNull(),
    answerText: text('answer_text').notNull(),
    marksAwarded: integer('marks_awarded').notNull().default(0),
    adminComment: text('admin_comment').notNull().default(''),
  },
  (table) => [
    uniqueIndex('written_responses_app_question_idx').on(
      table.applicationId,
      table.questionId,
    ),
  ],
);

export const adminUsers = pgTable('admin_users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('admin'), // 'super_admin' | 'admin'
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at'),
});

export const staffEvaluations = pgTable('staff_evaluations', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .references(() => applications.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  evaluatorAdminId: integer('evaluator_admin_id').references(() => adminUsers.id),
  evaluatorEmail: text('evaluator_email').notNull().default(''),
  privateNotes: text('private_notes').notNull().default(''),
  recommendationTier: text('recommendation_tier').notNull().default('Needs Further Review'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const applicationStatusHistory = pgTable('application_status_history', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id')
    .references(() => applications.id, { onDelete: 'cascade' })
    .notNull(),
  previousStatus: text('previous_status'),
  newStatus: text('new_status').notNull(),
  changedByEmail: text('changed_by_email').notNull(),
  note: text('note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const recruitmentSettings = pgTable('recruitment_settings', {
  id: integer('id').primaryKey().default(1),
  isRecruitmentOpen: boolean('is_recruitment_open').notNull().default(true),
  vcModEnabled: boolean('vc_mod_enabled').notNull().default(true),
  ticketSupportEnabled: boolean('ticket_support_enabled').notNull().default(true),
  chatModEnabled: boolean('chat_mod_enabled').notNull().default(true),
  requirements: jsonb('requirements').$type<string[]>().notNull(),
  instructions: text('instructions').notNull(),
  discordWebhookUrl: text('discord_webhook_url').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const applicantsRelations = relations(applicants, ({ many }) => ({
  applications: many(applications),
}));

export const applicationsRelations = relations(applications, ({ one, many }) => ({
  applicant: one(applicants, {
    fields: [applications.applicantId],
    references: [applicants.id],
  }),
  mcqResponses: many(mcqResponses),
  writtenResponses: many(writtenResponses),
  evaluation: one(staffEvaluations, {
    fields: [applications.id],
    references: [staffEvaluations.applicationId],
  }),
  statusHistory: many(applicationStatusHistory),
}));

export const questionsRelations = relations(questions, ({ one }) => ({
  answerKey: one(answerKeys, {
    fields: [questions.id],
    references: [answerKeys.questionId],
  }),
}));

export const mcqResponsesRelations = relations(mcqResponses, ({ one }) => ({
  application: one(applications, {
    fields: [mcqResponses.applicationId],
    references: [applications.id],
  }),
  question: one(questions, {
    fields: [mcqResponses.questionId],
    references: [questions.id],
  }),
}));

export const writtenResponsesRelations = relations(writtenResponses, ({ one }) => ({
  application: one(applications, {
    fields: [writtenResponses.applicationId],
    references: [applications.id],
  }),
  question: one(questions, {
    fields: [writtenResponses.questionId],
    references: [questions.id],
  }),
}));

export const staffEvaluationsRelations = relations(staffEvaluations, ({ one }) => ({
  application: one(applications, {
    fields: [staffEvaluations.applicationId],
    references: [applications.id],
  }),
  evaluator: one(adminUsers, {
    fields: [staffEvaluations.evaluatorAdminId],
    references: [adminUsers.id],
  }),
}));

export const applicationStatusHistoryRelations = relations(
  applicationStatusHistory,
  ({ one }) => ({
    application: one(applications, {
      fields: [applicationStatusHistory.applicationId],
      references: [applications.id],
    }),
  }),
);
