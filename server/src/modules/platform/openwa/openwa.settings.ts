import { randomBytes } from 'node:crypto';
import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { logs } from '@observability/log';
import { openToken, sealToken } from '@modules/crm/marketing/social/social.tokens';
import { parseChatId, CHAT_ID_HELP } from '@modules/crm/whatsapp/whatsapp.chat-id';
import { issuesText } from '@utils/zod-issues';
import { capabilityByOp } from './capabilities/registry';
import { OPENWA_SETTINGS_KEY, OpenWaSettingsModel, type OpenWaSettingsDoc } from './openwa.model';

/**
 * Tech › OpenWA › Settings. Super Admin can always do everything; the role lists widen it. Who may
 * change the role lists is Super Admin alone, so a Tech Manager cannot hand the gateway to anyone.
 */

/** The seats a role list may name. */
export const ASSIGNABLE_ROLES = ['TECH_MANAGER', 'CRM_MANAGER', 'COMMUNICATIONS_MANAGER'] as const;
const DEFAULT_ROLES: readonly string[] = ['TECH_MANAGER'];
const DUPLICATE_KEY = 11000;

/**
 * Switched off until a person saves another list in Tech › OpenWA › Settings: nothing. Stories,
 * profile changes and force-kill used to start off; they stay guarded the way every change is: only
 * the write or destructive seats may run them, each needs the person's yes (mcp_confirm), and an
 * admin can still switch any of them off. A list an admin saved is never replaced by this default.
 */
export const DEFAULT_DISABLED: readonly string[] = [];

export const SETTINGS_LIMITS = {
  writesPerMinute: { min: 1, max: 60 },
  writesPerHour: { min: 1, max: 1_000 },
  sendsPerDay: { min: 1, max: 1_000 },
  eventRetentionDays: { min: 1, max: 365 },
  auditRetentionDays: { min: 30, max: 3_650 },
  listMax: 500,
} as const;

export interface OpenWaSettings {
  read_roles: string[];
  write_roles: string[];
  destructive_roles: string[];
  disabled_capabilities: string[];
  blocked_accounts: string[];
  blocked_chats: string[];
  group_writes_need_allowlist: boolean;
  allowed_write_chats: string[];
  writes_per_minute: number;
  writes_per_hour: number;
  sends_per_day_per_account: number;
  event_retention_days: number;
  audit_retention_days: number;
  events_enabled: boolean;
  updated_by: string | null;
  updated_at: string | null;
}

const toSettings = (row: OpenWaSettingsDoc | null): OpenWaSettings => ({
  read_roles: row?.read_roles ?? [...DEFAULT_ROLES],
  write_roles: row?.write_roles ?? [...DEFAULT_ROLES],
  destructive_roles: row?.destructive_roles ?? [...DEFAULT_ROLES],
  disabled_capabilities: row?.disabled_capabilities ?? [...DEFAULT_DISABLED],
  blocked_accounts: row?.blocked_accounts ?? [],
  blocked_chats: row?.blocked_chats ?? [],
  group_writes_need_allowlist: row?.group_writes_need_allowlist ?? false,
  allowed_write_chats: row?.allowed_write_chats ?? [],
  writes_per_minute: row?.writes_per_minute ?? 10,
  writes_per_hour: row?.writes_per_hour ?? 120,
  sends_per_day_per_account: row?.sends_per_day_per_account ?? 200,
  event_retention_days: row?.event_retention_days ?? 30,
  audit_retention_days: row?.audit_retention_days ?? 365,
  events_enabled: row?.events_enabled ?? true,
  updated_by: row?.updated_by ?? null,
  updated_at: row?.updated_at ? new Date(row.updated_at).toISOString() : null,
});

export async function getOpenWaSettings(): Promise<OpenWaSettings> {
  const row = await OpenWaSettingsModel.findOne({ key: OPENWA_SETTINGS_KEY }).lean<OpenWaSettingsDoc>();
  return toSettings(row);
}

const role = z.enum(ASSIGNABLE_ROLES);
const chat = z.string().transform((value, ctx) => {
  const parsed = parseChatId(value);
  if (!parsed) {
    ctx.addIssue({ code: 'custom', message: `${value}: ${CHAT_ID_HELP}` });
    return z.NEVER;
  }
  return parsed.jid;
});
const capability = z.string().refine((op) => !!capabilityByOp(op), { message: 'Name a capability by its operation id.' });
const bounded = (limits: { min: number; max: number }) => z.number().int().min(limits.min).max(limits.max);
const list = <T extends z.ZodType>(item: T) => z.array(item).max(SETTINGS_LIMITS.listMax);

export const settingsInput = z
  .object({
    read_roles: list(role),
    write_roles: list(role),
    destructive_roles: list(role),
    disabled_capabilities: list(capability),
    blocked_accounts: list(z.string().trim().min(1).max(64)),
    blocked_chats: list(chat),
    group_writes_need_allowlist: z.boolean(),
    allowed_write_chats: list(chat),
    writes_per_minute: bounded(SETTINGS_LIMITS.writesPerMinute),
    writes_per_hour: bounded(SETTINGS_LIMITS.writesPerHour),
    sends_per_day_per_account: bounded(SETTINGS_LIMITS.sendsPerDay),
    event_retention_days: bounded(SETTINGS_LIMITS.eventRetentionDays),
    audit_retention_days: bounded(SETTINGS_LIMITS.auditRetentionDays),
    events_enabled: z.boolean(),
  })
  .partial()
  .strict();

export type OpenWaSettingsInput = z.input<typeof settingsInput>;

const ROLE_FIELDS = ['read_roles', 'write_roles', 'destructive_roles'] as const;

/** Save the fields given. Role lists change only for Super Admin; everything else for whoever may manage. */
export async function updateOpenWaSettings(raw: unknown, by: { id: string; superAdmin: boolean }): Promise<OpenWaSettings> {
  const parsed = settingsInput.safeParse(raw);
  if (!parsed.success) throw new GraphQLError(issuesText(parsed.error), { extensions: { code: 'BAD_USER_INPUT' } });
  const changes = parsed.data;
  if (!by.superAdmin && ROLE_FIELDS.some((field) => changes[field] !== undefined)) {
    throw new GraphQLError('Only a Super Admin can change who may use OpenWA.', { extensions: { code: 'FORBIDDEN' } });
  }
  const current = await getOpenWaSettings();
  if ((changes.writes_per_minute ?? current.writes_per_minute) > (changes.writes_per_hour ?? current.writes_per_hour)) {
    throw new GraphQLError('Writes per minute cannot be more than writes per hour.', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  await OpenWaSettingsModel.updateOne(
    { key: OPENWA_SETTINGS_KEY },
    { $set: { ...changes, updated_by: by.id }, $setOnInsert: { key: OPENWA_SETTINGS_KEY } },
    { upsert: true }
  );
  return getOpenWaSettings();
}

/**
 * The stored secret in the clear; '' when there is none, or when it was sealed with another stack's key
 * (staging's database is cloned from production's). The secret is this server's own and is pushed to the
 * gateway on every webhook tick, so an unreadable one is replaced rather than left to fail every tick.
 */
function readableSecret(sealed: string | undefined): string {
  if (!sealed) return '';
  try {
    return openToken(sealed);
  } catch (error) {
    logs.server.warn('platform.openwa', 'webhookSecret', { error, msg: 'the stored webhook secret could not be opened; minting a new one' });
    return '';
  }
}

/** The webhook HMAC key in the clear, minted and sealed on first use, and again when the stored one cannot be opened. */
export async function webhookSecret(): Promise<string> {
  const row = await OpenWaSettingsModel.findOne({ key: OPENWA_SETTINGS_KEY }).select('webhook_secret').lean<OpenWaSettingsDoc>();
  const stored = readableSecret(row?.webhook_secret);
  if (stored) return stored;
  const minted = randomBytes(32).toString('hex');
  // Replace only what was read (nothing, or the exact unreadable value), so a secret another server
  // saved meanwhile is kept.
  const unreadable = row?.webhook_secret ? [{ webhook_secret: row.webhook_secret }] : [];
  // Only the first writer wins, so two servers starting together agree on one secret: the loser's
  // upsert collides on the unique key (11000) and it reads the winner's secret below.
  try {
    await OpenWaSettingsModel.updateOne(
      { key: OPENWA_SETTINGS_KEY, $or: [{ webhook_secret: '' }, { webhook_secret: { $exists: false } }, ...unreadable] },
      { $set: { webhook_secret: sealToken(minted) }, $setOnInsert: { key: OPENWA_SETTINGS_KEY } },
      { upsert: true }
    );
  } catch (error) {
    if ((error as { code?: number }).code !== DUPLICATE_KEY) throw error;
  }
  const saved = await OpenWaSettingsModel.findOne({ key: OPENWA_SETTINGS_KEY }).select('webhook_secret').lean<OpenWaSettingsDoc>();
  return saved?.webhook_secret ? openToken(saved.webhook_secret) : minted;
}
