const ALLOWED_DISCORD_WEBHOOK_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
]);

export function validateDiscordWebhookUrl(rawUrl: string): { valid: boolean; normalized: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, normalized: '' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, normalized: '', error: 'Webhook URL must be a valid HTTPS URL.' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, normalized: '', error: 'Webhook URL must use HTTPS.' };
  }

  if (!ALLOWED_DISCORD_WEBHOOK_HOSTS.has(parsed.hostname.toLowerCase())) {
    return {
      valid: false,
      normalized: '',
      error: 'Webhook URL must point to an official discord.com or discordapp.com webhook endpoint.',
    };
  }

  if (!/^\/api\/webhooks\/\d+\/[A-Za-z0-9_-]+$/.test(parsed.pathname)) {
    return {
      valid: false,
      normalized: '',
      error: 'Webhook URL path must match /api/webhooks/<id>/<token>.',
    };
  }

  return { valid: true, normalized: parsed.toString() };
}

export function maskWebhookUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const parts = parsed.pathname.split('/');
    const webhookId = parts[3] || '';
    return `${parsed.origin}/api/webhooks/${webhookId}/••••••••`;
  } catch {
    return 'Configured';
  }
}

export interface WebhookApplicationPayload {
  discordUsername: string;
  discordUserId: string;
  roleTitle: string;
  referenceId: string;
  mcqScore: number;
  isTest?: boolean;
}

export async function sendDiscordApplicationWebhook(
  configuredUrl: string,
  payload: WebhookApplicationPayload,
): Promise<{ sent: boolean; error?: string }> {
  const targetUrl = (configuredUrl || process.env['DISCORD_WEBHOOK_URL'] || '').trim();
  if (!targetUrl) {
    return { sent: false };
  }

  const check = validateDiscordWebhookUrl(targetUrl);
  if (!check.valid || !check.normalized) {
    return { sent: false, error: check.error || 'Invalid webhook URL' };
  }

  const headerLine = payload.isTest
    ? 'TEST NOTIFICATION — NEW STAFF APPLICATION RECEIVED'
    : 'NEW STAFF APPLICATION RECEIVED';

  const content = [
    `**${headerLine}**`,
    '',
    '**Server:** Deadline | Indian',
    '',
    `**Applicant:** ${payload.discordUsername}`,
    `**Discord ID:** ${payload.discordUserId}`,
    `**Position:** ${payload.roleTitle}`,
    `**Reference ID:** ${payload.referenceId}`,
    `**MCQ Score:** ${payload.mcqScore} / 25`,
    '**Status:** Pending Review',
  ].join('\n');

  try {
    const response = await fetch(check.normalized, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'Deadline | Indian Recruitment',
        content,
        embeds: [
          {
            title: headerLine,
            color: 0x5865f2,
            fields: [
              { name: 'Server', value: 'Deadline | Indian', inline: true },
              { name: 'Position', value: payload.roleTitle, inline: true },
              { name: 'Status', value: 'Pending Review', inline: true },
              { name: 'Applicant', value: payload.discordUsername, inline: true },
              { name: 'Discord ID', value: payload.discordUserId, inline: true },
              { name: 'MCQ Score', value: `${payload.mcqScore} / 25`, inline: true },
              { name: 'Reference ID', value: payload.referenceId, inline: false },
            ],
            footer: { text: 'Deadline | Indian – Staff Recruitment Portal' },
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });

    if (!response.ok) {
      return { sent: false, error: `Discord returned status ${response.status}` };
    }
    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'Failed to deliver webhook',
    };
  }
}
