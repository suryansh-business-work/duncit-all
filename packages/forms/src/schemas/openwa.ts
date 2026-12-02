import { isWhatsappChatId } from '@duncit/regex';
import { z } from 'zod';

import type { Translate } from './translate';

/**
 * Tech › OpenWA: the WhatsApp gateway's settings and the chat it reads. The numbers are the server's own
 * (`SETTINGS_LIMITS` and `HISTORY_LIMITS` in server/src/modules/platform/openwa); the server checks every
 * value again, so these only save a round trip and say what is wrong beside the field.
 */
export const OPENWA_SETTINGS_LIMITS = {
  writesPerMinute: { min: 1, max: 60 },
  writesPerHour: { min: 1, max: 1_000 },
  sendsPerDay: { min: 1, max: 1_000 },
  eventRetentionDays: { min: 1, max: 365 },
  auditRetentionDays: { min: 30, max: 3_650 },
  listMax: 500,
  accountMax: 64,
  capabilityMax: 128,
} as const;

/** How many messages one history read may ask for. */
export const OPENWA_HISTORY_LIMITS = { min: 1, max: 500, fallback: 50 } as const;

/** One entry a line; blank lines are dropped. */
export const openWaLinesOf = (text: string): string[] =>
  text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

/** A chat as the gateway names it: a number with country code or a JID. */
export const makeOpenWaChatIdRule = (t: Translate) =>
  z.string().trim().min(1, t('openwa.form.chatIdRequired')).refine(isWhatsappChatId, t('openwa.form.chatIdInvalid'));

function whole(t: Translate, { min, max }: { min: number; max: number }) {
  const message = t('openwa.settings.whole', { vars: { min, max } });
  return z.coerce.number({ error: message }).int(message).min(min, message).max(max, message);
}

/** Lines of text, at most `listMax`, each one `valid`; the first bad line is named. */
function lines(t: Translate, valid: (line: string) => boolean, badKey: string) {
  return z.string().superRefine((text, ctx) => {
    const entries = openWaLinesOf(text);
    if (entries.length > OPENWA_SETTINGS_LIMITS.listMax) {
      ctx.addIssue({ code: 'custom', message: t('openwa.settings.tooMany', { vars: { max: OPENWA_SETTINGS_LIMITS.listMax } }) });
      return;
    }
    const bad = entries.find((line) => !valid(line));
    if (bad !== undefined) ctx.addIssue({ code: 'custom', message: t(badKey, { vars: { value: bad } }) });
  });
}

const upTo = (max: number) => (line: string) => line.length <= max;

export function makeOpenWaSettingsSchema(t: Translate) {
  const L = OPENWA_SETTINGS_LIMITS;
  return z
    .object({
      read_roles: z.array(z.string()),
      write_roles: z.array(z.string()),
      destructive_roles: z.array(z.string()),
      disabled_capabilities: lines(t, upTo(L.capabilityMax), 'openwa.settings.badCapability'),
      blocked_accounts: lines(t, upTo(L.accountMax), 'openwa.settings.badAccount'),
      blocked_chats: lines(t, isWhatsappChatId, 'openwa.settings.badChat'),
      group_writes_need_allowlist: z.boolean(),
      allowed_write_chats: lines(t, isWhatsappChatId, 'openwa.settings.badChat'),
      writes_per_minute: whole(t, L.writesPerMinute),
      writes_per_hour: whole(t, L.writesPerHour),
      sends_per_day_per_account: whole(t, L.sendsPerDay),
      event_retention_days: whole(t, L.eventRetentionDays),
      audit_retention_days: whole(t, L.auditRetentionDays),
      events_enabled: z.boolean(),
    })
    .refine((values) => values.writes_per_minute <= values.writes_per_hour, { message: t('openwa.settings.minuteOverHour'), path: ['writes_per_minute'] });
}

export type OpenWaSettingsValues = z.output<ReturnType<typeof makeOpenWaSettingsSchema>>;

/** The stored settings, as the server answers them. */
export interface OpenWaSettingsSource {
  read_roles: readonly string[];
  write_roles: readonly string[];
  destructive_roles: readonly string[];
  disabled_capabilities: readonly string[];
  blocked_accounts: readonly string[];
  blocked_chats: readonly string[];
  group_writes_need_allowlist: boolean;
  allowed_write_chats: readonly string[];
  writes_per_minute: number;
  writes_per_hour: number;
  sends_per_day_per_account: number;
  event_retention_days: number;
  audit_retention_days: number;
  events_enabled: boolean;
}

export const toOpenWaSettingsValues = (settings: OpenWaSettingsSource): OpenWaSettingsValues => ({
  read_roles: [...settings.read_roles],
  write_roles: [...settings.write_roles],
  destructive_roles: [...settings.destructive_roles],
  disabled_capabilities: settings.disabled_capabilities.join('\n'),
  blocked_accounts: settings.blocked_accounts.join('\n'),
  blocked_chats: settings.blocked_chats.join('\n'),
  group_writes_need_allowlist: settings.group_writes_need_allowlist,
  allowed_write_chats: settings.allowed_write_chats.join('\n'),
  writes_per_minute: settings.writes_per_minute,
  writes_per_hour: settings.writes_per_hour,
  sends_per_day_per_account: settings.sends_per_day_per_account,
  event_retention_days: settings.event_retention_days,
  audit_retention_days: settings.audit_retention_days,
  events_enabled: settings.events_enabled,
});

/**
 * What `updateOpenwaSettings` is sent. The role lists go only when the person may change them (Super
 * Admin): the server refuses the whole save when anyone else names them.
 */
export function toOpenWaSettingsInput(values: OpenWaSettingsValues, withRoles: boolean) {
  const rest = {
    disabled_capabilities: openWaLinesOf(values.disabled_capabilities),
    blocked_accounts: openWaLinesOf(values.blocked_accounts),
    blocked_chats: openWaLinesOf(values.blocked_chats),
    group_writes_need_allowlist: values.group_writes_need_allowlist,
    allowed_write_chats: openWaLinesOf(values.allowed_write_chats),
    writes_per_minute: values.writes_per_minute,
    writes_per_hour: values.writes_per_hour,
    sends_per_day_per_account: values.sends_per_day_per_account,
    event_retention_days: values.event_retention_days,
    audit_retention_days: values.audit_retention_days,
    events_enabled: values.events_enabled,
  };
  if (!withRoles) return rest;
  return { read_roles: values.read_roles, write_roles: values.write_roles, destructive_roles: values.destructive_roles, ...rest };
}
