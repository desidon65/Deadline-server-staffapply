import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminUsers,
  answerKeys,
  questions,
  recruitmentSettings,
} from './schema.ts';
import { SERVER_QUESTION_BANK } from '../server/questionBank.ts';
import { DEFAULT_INSTRUCTIONS, DEFAULT_REQUIREMENTS } from '../shared/roles.ts';

const INITIAL_SUPER_ADMIN_EMAIL = 'bickyffkr@gmail.com';

let seedPromise: Promise<void> | null = null;

async function runSeed(): Promise<void> {
  for (const item of SERVER_QUESTION_BANK) {
    const [upsertedQuestion] = await db
      .insert(questions)
      .values({
        code: item.code,
        role: item.role,
        questionType: item.questionType,
        sortOrder: item.sortOrder,
        prompt: item.prompt,
        options: item.options,
      })
      .onConflictDoUpdate({
        target: questions.code,
        set: {
          role: item.role,
          questionType: item.questionType,
          sortOrder: item.sortOrder,
          prompt: item.prompt,
          options: item.options,
        },
      })
      .returning({ id: questions.id });

    if (item.questionType === 'MCQ' && item.correctOption && upsertedQuestion) {
      await db
        .insert(answerKeys)
        .values({
          questionId: upsertedQuestion.id,
          correctOption: item.correctOption,
        })
        .onConflictDoUpdate({
          target: answerKeys.questionId,
          set: { correctOption: item.correctOption },
        });
    }
  }

  const existingSettings = await db
    .select()
    .from(recruitmentSettings)
    .where(eq(recruitmentSettings.id, 1))
    .limit(1);

  if (existingSettings.length === 0) {
    await db
      .insert(recruitmentSettings)
      .values({
        id: 1,
        isRecruitmentOpen: true,
        vcModEnabled: true,
        ticketSupportEnabled: true,
        chatModEnabled: true,
        requirements: DEFAULT_REQUIREMENTS,
        instructions: DEFAULT_INSTRUCTIONS,
        discordWebhookUrl: '',
      })
      .onConflictDoNothing();
  }

  const extraAdminEmails = (process.env['ADMIN_EMAILS'] || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);

  const adminSeeds = Array.from(new Set([INITIAL_SUPER_ADMIN_EMAIL, ...extraAdminEmails]));

  for (const email of adminSeeds) {
    await db
      .insert(adminUsers)
      .values({
        email,
        displayName: email === INITIAL_SUPER_ADMIN_EMAIL ? 'Lead Administrator' : email.split('@')[0],
        role: email === INITIAL_SUPER_ADMIN_EMAIL ? 'super_admin' : 'admin',
        isActive: true,
      })
      .onConflictDoNothing();
  }
}

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}
