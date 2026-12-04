import { describe, expect, it } from 'vitest';
import {
  makeOpenWaChatIdRule,
  makeOpenWaSettingsSchema,
  OPENWA_HISTORY_LIMITS,
  OPENWA_SETTINGS_LIMITS,
  openWaLinesOf,
  toOpenWaSettingsInput,
  toOpenWaSettingsValues,
  type OpenWaSettingsSource,
} from '../src/schemas/openwa';

/** The key comes back with its vars, so each assertion names the message shown. */
const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key} ${JSON.stringify(options.vars)}` : key);
const schema = makeOpenWaSettingsSchema(t);

const stored: OpenWaSettingsSource = {
  read_roles: ['TECH_MANAGER'],
  write_roles: ['TECH_MANAGER'],
  destructive_roles: [],
  disabled_capabilities: ['ProfileController_setName', 'SessionController_forceKill'],
  blocked_accounts: ['acc-2'],
  blocked_chats: ['919812345678@c.us'],
  group_writes_need_allowlist: true,
  allowed_write_chats: ['120363025555555555@g.us'],
  writes_per_minute: 10,
  writes_per_hour: 120,
  sends_per_day_per_account: 200,
  event_retention_days: 30,
  audit_retention_days: 365,
  events_enabled: true,
};
const values = toOpenWaSettingsValues(stored);
const messages = (over: Record<string, unknown>) => {
  const result = schema.safeParse({ ...values, ...over });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('openWaLinesOf', () => {
  it('keeps one trimmed entry a line and drops the blank ones', () => {
    expect(openWaLinesOf('  a \n\n b\n   \n')).toEqual(['a', 'b']);
    expect(openWaLinesOf('')).toEqual([]);
  });
});

describe('makeOpenWaSettingsSchema', () => {
  it('takes the stored settings as they are, numbers typed as text included', () => {
    expect(messages({})).toEqual([]);
    const parsed = schema.parse({ ...values, writes_per_minute: '5', audit_retention_days: '30' });
    expect(parsed.writes_per_minute).toBe(5);
    expect(parsed.audit_retention_days).toBe(30);
  });

  it('holds every pace and retention value to the server limits', () => {
    const L = OPENWA_SETTINGS_LIMITS;
    expect(messages({ writes_per_minute: 0 })).toEqual([`writes_per_minute: openwa.settings.whole {"min":1,"max":60}`]);
    expect(messages({ writes_per_minute: 61, writes_per_hour: 1000 })).toEqual([`writes_per_minute: openwa.settings.whole {"min":1,"max":60}`]);
    expect(messages({ writes_per_hour: 1001 })).toEqual([`writes_per_hour: openwa.settings.whole {"min":1,"max":1000}`]);
    expect(messages({ sends_per_day_per_account: 2.5 })).toEqual([`sends_per_day_per_account: openwa.settings.whole {"min":1,"max":1000}`]);
    expect(messages({ event_retention_days: L.eventRetentionDays.max + 1 })).toHaveLength(1);
    expect(messages({ audit_retention_days: L.auditRetentionDays.min - 1 })).toEqual([`audit_retention_days: openwa.settings.whole {"min":30,"max":3650}`]);
    expect(messages({ writes_per_hour: 'many' })).toEqual([`writes_per_hour: openwa.settings.whole {"min":1,"max":1000}`]);
  });

  it('refuses more writes a minute than an hour, on the minute field', () => {
    expect(messages({ writes_per_minute: 50, writes_per_hour: 40 })).toEqual(['writes_per_minute: openwa.settings.minuteOverHour']);
    expect(messages({ writes_per_minute: 40, writes_per_hour: 40 })).toEqual([]);
  });

  it('names the first chat that is not a WhatsApp chat id, in both chat lists', () => {
    expect(messages({ blocked_chats: '919812345678\nnot a chat\nalso bad' })).toEqual(['blocked_chats: openwa.settings.badChat {"value":"not a chat"}']);
    expect(messages({ allowed_write_chats: 'x@gmail.com' })).toEqual(['allowed_write_chats: openwa.settings.badChat {"value":"x@gmail.com"}']);
  });

  it('refuses an account or capability name past its length', () => {
    expect(messages({ blocked_accounts: 'a'.repeat(65) })).toEqual([`blocked_accounts: openwa.settings.badAccount {"value":"${'a'.repeat(65)}"}`]);
    expect(messages({ blocked_accounts: 'a'.repeat(64) })).toEqual([]);
    expect(messages({ disabled_capabilities: 'C'.repeat(129) })).toEqual([`disabled_capabilities: openwa.settings.badCapability {"value":"${'C'.repeat(129)}"}`]);
  });

  it('refuses a list longer than the server keeps', () => {
    const many = Array.from({ length: OPENWA_SETTINGS_LIMITS.listMax + 1 }, (_, i) => `acc-${i}`).join('\n');
    expect(messages({ blocked_accounts: many })).toEqual(['blocked_accounts: openwa.settings.tooMany {"max":500}']);
    const enough = Array.from({ length: OPENWA_SETTINGS_LIMITS.listMax }, (_, i) => `acc-${i}`).join('\n');
    expect(messages({ blocked_accounts: enough })).toEqual([]);
  });
});

describe('toOpenWaSettingsValues and toOpenWaSettingsInput', () => {
  it('opens the lists one entry a line', () => {
    expect(values.disabled_capabilities).toBe('ProfileController_setName\nSessionController_forceKill');
    expect(values.read_roles).toEqual(['TECH_MANAGER']);
    expect(values.read_roles).not.toBe(stored.read_roles);
  });

  it('sends the role lists only for a Super Admin', () => {
    const edited = { ...values, blocked_chats: ' 919812345678@c.us \n\n120363025555555555@g.us', read_roles: ['TECH_MANAGER', 'CRM_MANAGER'] };
    const plain = toOpenWaSettingsInput(edited, false);
    expect(plain).not.toHaveProperty('read_roles');
    expect(plain.blocked_chats).toEqual(['919812345678@c.us', '120363025555555555@g.us']);
    expect(plain).toMatchObject({ group_writes_need_allowlist: true, writes_per_minute: 10, events_enabled: true, allowed_write_chats: ['120363025555555555@g.us'] });
    expect(toOpenWaSettingsInput(edited, true)).toMatchObject({ read_roles: ['TECH_MANAGER', 'CRM_MANAGER'], write_roles: ['TECH_MANAGER'], destructive_roles: [] });
  });
});

describe('makeOpenWaChatIdRule', () => {
  const rule = makeOpenWaChatIdRule(t);
  it('takes a number or a JID, trimmed', () => {
    expect(rule.parse(' 120363025555555555@g.us ')).toBe('120363025555555555@g.us');
    expect(rule.parse('919812345678')).toBe('919812345678');
  });

  it('asks for a chat when blank and refuses what no chat id looks like', () => {
    expect(rule.safeParse('  ').error?.issues.map((issue) => issue.message)).toContain('openwa.form.chatIdRequired');
    expect(rule.safeParse('hello').error?.issues.map((issue) => issue.message)).toEqual(['openwa.form.chatIdInvalid']);
  });

  it('reads at most the server history limit', () => {
    expect(OPENWA_HISTORY_LIMITS).toEqual({ min: 1, max: 500, fallback: 50 });
  });
});
