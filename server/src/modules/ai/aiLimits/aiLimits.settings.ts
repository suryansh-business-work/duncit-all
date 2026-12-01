import { GraphQLError } from 'graphql';
import { z } from 'zod';
import { logs } from '@observability/log';
import { OPENAI_TASKS, OPENAI_TASK_KEYS, isOpenAiTaskKey } from '@modules/ai/openaiUsage/openaiUsage.tasks';
import { auditActorName } from '@utils/audit-actor';
import { AiLimitSettingsModel, type IAiLimitSettings } from './aiLimits.model';
import { rebuildCounters } from './aiLimits.counters';
import {
  AI_LIMIT_PERIODS,
  DEFAULT_CHANNEL_LIMIT_USD,
  DEFAULT_USER_LIMIT_USD,
  LIMIT_BOUNDS,
  type AiLimitPeriod,
} from './aiLimits.types';

/**
 * The one settings document, read in front of every AI call.
 *
 * Cached for a few seconds because of that. The process that saves a change
 * drops its own copy at once; the job worker picks it up within the window.
 */

const KEY = 'global';
const CACHE_MS = 10_000;

/** Everything the limits are computed from. */
export interface AiLimitSettings {
  enabled: boolean;
  period: AiLimitPeriod;
  default_user_usd: number;
  default_user_limit_tokens: number | null;
  default_channel_usd: number;
  exempt_tasks: string[];
  email_admins: boolean;
  email_users: boolean;
  alert_emails: string[];
  updated_by_name: string;
  updated_at: Date;
  /** When counting started: no figure on these screens is older. */
  started_at: Date;
}

/**
 * Safety checks, never stopped by a limit: a pod, product or picture nobody
 * screened is worse than a few cents over budget. Still counted.
 */
export const defaultExemptTasks = (): string[] => OPENAI_TASK_KEYS.filter((key) => OPENAI_TASKS[key].module === 'Moderation');

const toSettings = (doc: IAiLimitSettings): AiLimitSettings => ({
  enabled: doc.enabled,
  period: doc.period,
  default_user_usd: doc.default_user_usd,
  default_user_limit_tokens: doc.default_user_limit_tokens ?? null,
  default_channel_usd: doc.default_channel_usd,
  exempt_tasks: [...doc.exempt_tasks],
  email_admins: doc.email_admins,
  email_users: doc.email_users,
  alert_emails: [...doc.alert_emails],
  updated_by_name: doc.updated_by_name,
  updated_at: doc.updated_at,
  started_at: doc.created_at,
});

let cache: { at: number; settings: AiLimitSettings } | null = null;

/** Forget the cached copy — called after a save, and by tests. */
export function clearAiLimitSettingsCache(): void {
  cache = null;
}

/** First use: the shipped defaults, written once. */
async function createDefaults(): Promise<IAiLimitSettings> {
  return AiLimitSettingsModel.findOneAndUpdate(
    { key: KEY },
    {
      $setOnInsert: {
        enabled: true,
        period: 'MONTH',
        default_user_usd: DEFAULT_USER_LIMIT_USD,
        default_user_limit_tokens: null,
        default_channel_usd: DEFAULT_CHANNEL_LIMIT_USD,
        exempt_tasks: defaultExemptTasks(),
        email_admins: true,
        email_users: true,
        alert_emails: [],
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  ).lean<IAiLimitSettings>();
}

export async function getAiLimitSettings(): Promise<AiLimitSettings> {
  const current = cache;
  if (current && Date.now() - current.at < CACHE_MS) return current.settings;
  const doc = (await AiLimitSettingsModel.findOne({ key: KEY }).lean<IAiLimitSettings>()) ?? (await createDefaults());
  const settings = toSettings(doc);
  cache = { at: Date.now(), settings };
  return settings;
}

/* --------------------------------- save --------------------------------- */

const usd = z
  .number({ error: 'Enter an amount in USD' })
  .min(0, 'The amount cannot be negative')
  .max(LIMIT_BOUNDS.maxUsd, `The most a limit can be is ${LIMIT_BOUNDS.maxUsd} USD`);

const inputSchema = z.object({
  enabled: z.boolean(),
  period: z.enum(AI_LIMIT_PERIODS),
  default_user_usd: usd,
  default_user_limit_tokens: z.number().int('Tokens are a whole number').min(1).max(LIMIT_BOUNDS.maxTokens).nullish(),
  default_channel_usd: usd,
  exempt_tasks: z.array(z.string()).refine((keys) => keys.every(isOpenAiTaskKey), 'One of the features is not known'),
  email_admins: z.boolean(),
  email_users: z.boolean(),
  alert_emails: z
    .array(z.email('One of the addresses is not a valid email'))
    .max(LIMIT_BOUNDS.maxAlertEmails, `At most ${LIMIT_BOUNDS.maxAlertEmails} addresses`),
});

export type AiLimitSettingsInput = z.input<typeof inputSchema>;

/** Field-level refusal, in the shape every form reads. */
export function refuseInput(error: z.ZodError): never {
  const fields = Object.fromEntries(error.issues.map((issue) => [issue.path.join('.'), issue.message]));
  throw new GraphQLError(error.issues[0].message, { extensions: { code: 'BAD_USER_INPUT', fields } });
}

export async function saveAiLimitSettings(raw: AiLimitSettingsInput, actorId: string): Promise<AiLimitSettings> {
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) refuseInput(parsed.error);
  const input = parsed.data;
  const before = await getAiLimitSettings();
  await AiLimitSettingsModel.findOneAndUpdate(
    { key: KEY },
    {
      $set: {
        ...input,
        default_user_limit_tokens: input.default_user_limit_tokens ?? null,
        exempt_tasks: [...new Set(input.exempt_tasks)],
        alert_emails: [...new Set(input.alert_emails.map((email) => email.trim().toLowerCase()))],
        updated_by_id: actorId,
        updated_by_name: await auditActorName(actorId),
      },
    },
  );
  clearAiLimitSettingsCache();
  const settings = await getAiLimitSettings();
  // A new period has no counters yet: without this, everybody's usage would
  // read as zero until the next call, and a used-up allowance would reopen.
  if (before.period !== settings.period) await rebuildCounters(settings);
  logs.server.info('aiLimits', 'settings', { user_id: actorId, enabled: settings.enabled, period: settings.period });
  return settings;
}
