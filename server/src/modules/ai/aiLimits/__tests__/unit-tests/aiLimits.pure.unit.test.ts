/**
 * The parts of AI usage limits that need no database: the calendar period, the
 * arithmetic of one allowance, where a call is counted, and the note put on a
 * response. With no database connected, the guard must let every call through.
 */
import { setAppTimeSettings } from '@utils/app-time';
import { requestIdentity, type RequestIdentity } from '@observability/requestIdentity';
import type { IAiLimitRule, IAiUsageCounter } from '../../aiLimits.model';
import { ceilingsOf, resolveAllowance, round6, stopReason } from '../../aiLimits.allowance';
import { appName, attributionNow, channelName, isLimitableApp, limitableApps } from '../../aiLimits.attribution';
import { targetId, targetsOf } from '../../aiLimits.counters';
import { aiLimitRefusal, countAiUsage, currentRefusal, refusalOf } from '../../aiLimits.guard';
import { limitText, money, usedText } from '../../aiLimits.notify';
import { periodEnd, periodKey, periodStart } from '../../aiLimits.period';
import { aiLimitPlugin } from '../../aiLimits.plugin';
import { reportDays } from '../../aiLimits.report';
import { defaultExemptTasks, type AiLimitSettings } from '../../aiLimits.settings';
import type { AiAllowance } from '../../aiLimits.types';

const settings = (over: Partial<AiLimitSettings> = {}): AiLimitSettings => ({
  enabled: true,
  period: 'MONTH',
  default_user_usd: 5,
  default_user_limit_tokens: null,
  default_channel_usd: 5,
  exempt_tasks: [],
  email_admins: true,
  email_users: true,
  alert_emails: [],
  updated_by_name: '',
  updated_at: new Date(0),
  started_at: new Date(0),
  ...over,
});

const rule = (over: Partial<IAiLimitRule> = {}) =>
  ({ scope: 'USER', key: 'u1', limit_usd: null, limit_tokens: null, unlimited: false, blocked: false, bonus_usd: 0, bonus_period: '', note: '', ...over }) as IAiLimitRule;
const counter = (over: Partial<IAiUsageCounter> = {}) => ({ cost_usd: 0, tokens: 0, calls: 0, blocked_calls: 0, ...over }) as IAiUsageCounter;

const USER = { scope: 'USER' as const, key: 'u1' };
const MWEB = { scope: 'CHANNEL' as const, key: 'MWEB' };
const SYSTEM = { scope: 'CHANNEL' as const, key: 'SYSTEM' };
const CRM = { scope: 'APP' as const, key: 'crm' };

describe('the period', () => {
  beforeEach(() => setAppTimeSettings({ time_zone: 'Asia/Kolkata' }));

  it('names the calendar period in the admin zone, not UTC', () => {
    // 20:00 UTC on the 30th is already 01:30 on 1 December in India.
    const now = new Date('2026-11-30T20:00:00Z');
    expect(periodKey('MONTH', now)).toBe('2026-12');
    expect(periodKey('DAY', now)).toBe('2026-12-01');
    expect(periodKey('WEEK', now)).toBe('2026-W49');
  });

  it('starts and ends at local midnight', () => {
    const now = new Date('2026-12-01T06:00:00Z');
    expect(periodStart('MONTH', now).toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(periodEnd('MONTH', now).toISOString()).toBe('2026-12-31T18:30:00.000Z');
    expect(periodStart('DAY', now).toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(periodEnd('DAY', now).toISOString()).toBe('2026-12-01T18:30:00.000Z');
    // 1 December 2026 is a Tuesday: the week runs Monday 30 November to Monday 7 December.
    expect(periodStart('WEEK', now).toISOString()).toBe('2026-11-29T18:30:00.000Z');
    expect(periodEnd('WEEK', now).toISOString()).toBe('2026-12-06T18:30:00.000Z');
  });

  it('rolls into the next month within a year', () => {
    expect(periodEnd('MONTH', new Date('2026-08-15T06:00:00Z')).toISOString()).toBe('2026-08-31T18:30:00.000Z');
  });

  it('keeps a whole day across a clock change', () => {
    setAppTimeSettings({ time_zone: 'America/New_York' });
    const now = new Date('2026-11-01T15:00:00Z');
    expect(periodStart('DAY', now).toISOString()).toBe('2026-11-01T04:00:00.000Z');
    expect(periodEnd('DAY', now).toISOString()).toBe('2026-11-02T05:00:00.000Z');
    setAppTimeSettings({ time_zone: 'Asia/Kolkata' });
  });
});

describe('one allowance', () => {
  it('gives a person and each budgeted channel the default, and everything else no ceiling', () => {
    expect(ceilingsOf(USER, settings(), undefined, '2026-12').limit_usd).toBe(5);
    expect(ceilingsOf(MWEB, settings({ default_channel_usd: 8 }), undefined, '2026-12').limit_usd).toBe(8);
    expect(ceilingsOf(SYSTEM, settings(), undefined, '2026-12').limit_usd).toBeNull();
    expect(ceilingsOf(CRM, settings(), undefined, '2026-12').limit_usd).toBeNull();
  });

  it('applies the default token ceiling to people only', () => {
    const withTokens = settings({ default_user_limit_tokens: 1000 });
    expect(ceilingsOf(USER, withTokens, undefined, '2026-12').limit_tokens).toBe(1000);
    expect(ceilingsOf(MWEB, withTokens, undefined, '2026-12').limit_tokens).toBeNull();
    expect(ceilingsOf(USER, withTokens, rule({ limit_tokens: 50 }), '2026-12').limit_tokens).toBe(50);
  });

  it('adds extra only in the period it was given for', () => {
    const extra = rule({ bonus_usd: 3, bonus_period: '2026-12' });
    expect(ceilingsOf(USER, settings(), extra, '2026-12')).toEqual({ limit_usd: 8, limit_tokens: null, bonus_usd: 3 });
    expect(ceilingsOf(USER, settings(), extra, '2027-01')).toEqual({ limit_usd: 5, limit_tokens: null, bonus_usd: 0 });
    // Extra on something with no ceiling is not a ceiling.
    expect(ceilingsOf(CRM, settings(), extra, '2026-12')).toEqual({ limit_usd: null, limit_tokens: null, bonus_usd: 0 });
  });

  it('reads the state off the tighter of the two ceilings', () => {
    const at = (cost: number, tokens = 0, r?: IAiLimitRule) => resolveAllowance(USER, settings(), r, counter({ cost_usd: cost, tokens, calls: 3 }), '2026-12');
    expect(at(0).state).toBe('OK');
    expect(at(3.99).state).toBe('OK');
    expect(at(4).state).toBe('NEAR');
    expect(at(5).state).toBe('REACHED');
    expect(at(9).percent).toBe(180);
    expect(at(1, 900, rule({ limit_tokens: 1000 }))).toMatchObject({ state: 'NEAR', percent: 90 });
    expect(at(1, 1000, rule({ limit_tokens: 1000 })).state).toBe('REACHED');
    expect(at(50, 0, rule({ unlimited: true }))).toMatchObject({ state: 'UNLIMITED', percent: 0, limit_usd: null, custom: true });
    expect(at(0, 0, rule({ blocked: true, note: 'abuse' }))).toMatchObject({ state: 'BLOCKED', note: 'abuse', custom: false });
  });

  it('treats a limit of zero as used up before the first call', () => {
    expect(resolveAllowance(USER, settings({ default_user_usd: 0 }), undefined, undefined, '2026-12')).toMatchObject({ state: 'REACHED', calls: 0, percent: 100 });
  });

  it('says what stopped the next call', () => {
    const reason = (cost: number, tokens: number, r?: IAiLimitRule) => stopReason(resolveAllowance(USER, settings(), r, counter({ cost_usd: cost, tokens }), '2026-12'));
    expect(reason(4.9, 0)).toBeNull();
    expect(reason(5, 0)).toBe('USD');
    expect(reason(1, 10, rule({ limit_tokens: 10 }))).toBe('TOKENS');
    expect(reason(0, 10, rule({ limit_tokens: 10, unlimited: false, limit_usd: null }))).toBe('TOKENS');
    expect(reason(0, 0, rule({ blocked: true }))).toBe('BLOCKED');
  });

  it('rounds money the way it is stored', () => {
    expect(round6(0.1 + 0.2)).toBe(0.3);
  });
});

describe('where a call is counted', () => {
  const during = (identity: RequestIdentity, userId?: string) => requestIdentity.run(identity, () => attributionNow(userId));

  it('reads the app each client declares', () => {
    expect(during({ surface: 'MWEB', app: 'mweb', user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130', user: { id: 'u1' }, duid: 'd1' })).toEqual({
      user_id: 'u1',
      channel: 'MWEB',
      app: 'mweb',
      platform: 'WEB',
      device: 'Chrome on Windows',
      device_id: 'd1',
    });
    expect(during({ surface: 'portal', app: 'CRM' })).toMatchObject({ channel: 'PORTAL', app: 'crm' });
    expect(during({ surface: 'ADMIN_PORTAL', app: 'admin' })).toMatchObject({ channel: 'PORTAL', app: 'admin' });
  });

  it('tells the native app from the CRM app, and Android from iPhone', () => {
    expect(during({ surface: 'NATIVE', app: 'native', platform: 'ANDROID' })).toMatchObject({ channel: 'NATIVE', app: 'native', platform: 'ANDROID', device: 'Duncit app on Android' });
    expect(during({ surface: 'NATIVE', app: 'native', platform: 'ios' })).toMatchObject({ platform: 'IOS', device: 'Duncit app on iPhone' });
    expect(during({ surface: 'NATIVE', app: 'crm-app', platform: 'ANDROID' })).toMatchObject({ channel: 'PORTAL', app: 'crm-app', device: 'CRM app on Android' });
    // Builds from before the platform header are told apart by their HTTP stack.
    expect(during({ surface: 'NATIVE', user_agent: 'okhttp/4.12' }).platform).toBe('ANDROID');
    expect(during({ surface: 'NATIVE', user_agent: 'Duncit/1 CFNetwork' }).platform).toBe('IOS');
    expect(during({ surface: 'NATIVE' }).platform).toBe('IOS');
  });

  it('counts a connected AI app as its own app, and an in-house engine as the app it was opened from', () => {
    const client = { surface: 'API', app: 'mcp-tools' };
    expect(during({ user: { id: 'u1' }, client, user_agent: 'Claude-User/1.0' })).toEqual({ user_id: 'u1', channel: 'PORTAL', app: 'mcp-apps', platform: '', device: 'Connected AI apps (MCP)', device_id: '' });
    expect(during({ user: { id: 'u1' }, client, surface: 'MWEB' })).toMatchObject({ channel: 'MWEB', app: 'mweb' });
  });

  it('files a made-up app in one shared bucket, so a header cannot mint counters', () => {
    expect(during({ surface: 'PORTAL', app: 'not-a-portal-1' }).app).toBe('other');
    expect(during({ surface: 'PORTAL' }).app).toBe('other');
  });

  it('separates background work from an unrecognised client', () => {
    expect(attributionNow()).toEqual({ user_id: '', channel: 'SYSTEM', app: 'system', platform: '', device: '', device_id: '' });
    expect(during({ ip: '203.0.113.7' })).toMatchObject({ channel: 'SYSTEM', app: 'system' });
    expect(during({ user: { id: 'u1' } })).toMatchObject({ user_id: 'u1', channel: 'OTHER', app: 'other', device: '' });
    expect(during({ surface: 'WEBSITE', user_agent: 'curl/8' })).toMatchObject({ channel: 'OTHER', platform: 'WEB' });
  });

  it('lets the call site name the person', () => {
    expect(during({ surface: 'MWEB', user: { id: 'u1' } }, 'u2').user_id).toBe('u2');
  });

  it('counts a call against its person, channel and app', () => {
    expect(targetsOf({ user_id: 'u1', channel: 'MWEB', app: 'mweb' }).map(targetId)).toEqual(['USER:u1', 'CHANNEL:MWEB', 'APP:mweb']);
    expect(targetsOf({ user_id: '', channel: 'SYSTEM', app: 'system' }).map(targetId)).toEqual(['CHANNEL:SYSTEM', 'APP:system']);
  });

  it('names apps and channels, and knows which apps can be limited', () => {
    expect([appName('crm'), appName('crm-app'), appName('mcp'), appName('mcp-apps'), appName('zzz')]).toEqual(['CRM', 'CRM app', 'MCP', 'Connected AI apps (MCP)', 'zzz']);
    expect([channelName('PORTAL'), channelName('zzz')]).toEqual(['Portals', 'zzz']);
    expect([isLimitableApp('marketing'), isLimitableApp('crm-app'), isLimitableApp('mcp-apps'), isLimitableApp('mweb')]).toEqual([true, true, true, false]);
    const names = limitableApps().map((app) => app.key);
    expect(names).toContain('crm');
    expect(names.at(-1)).toBe('mcp-apps');
    expect(new Set(names).size).toBe(names.length);
  });
});

describe('what people are told', () => {
  const allowance = (over: Partial<AiAllowance> = {}): AiAllowance => ({
    ...resolveAllowance(USER, settings(), undefined, counter({ cost_usd: 5, tokens: 12_345 }), '2026-12'),
    ...over,
  });

  it('prints money and tokens the way the ceiling is set', () => {
    expect(money(5)).toBe('$5.00');
    expect(usedText(allowance())).toBe('$5.00');
    expect(usedText(allowance({ limit_usd: null }))).toBe('12,345 tokens');
    expect(limitText(allowance())).toBe('$5.00');
    expect(limitText(allowance({ limit_tokens: 2000 }))).toBe('$5.00 / 2,000 tokens');
    expect(limitText(allowance({ limit_usd: null, limit_tokens: null }))).toBe('No limit');
  });

  it('explains the refusal for a person, a channel, an app and a switched-off account', () => {
    const say = (over: Partial<AiAllowance>, reason: 'USD' | 'TOKENS' | 'BLOCKED') => refusalOf(allowance(over), reason, settings()).message;
    expect(say({}, 'USD')).toMatch(/^Your AI usage limit of \$5 is used up\. It starts again on .+ You can request more\.$/);
    expect(say({ limit_tokens: 2000 }, 'TOKENS')).toMatch(/^Your AI usage limit of 2,000 token is used up/);
    expect(say({ scope: 'CHANNEL', key: 'MWEB' }, 'USD')).toMatch(/^The mWeb AI usage limit/);
    expect(say({ scope: 'APP', key: 'crm' }, 'USD')).toMatch(/^The CRM AI usage limit/);
    expect(say({}, 'BLOCKED')).toMatch(/switched off for your account/);
    expect(say({ scope: 'CHANNEL', key: 'NATIVE' }, 'BLOCKED')).toBe('AI usage is switched off for Native app.');
    expect(say({ scope: 'APP', key: 'crm' }, 'BLOCKED')).toBe('AI usage is switched off for CRM.');
  });

  it('carries the figures a screen needs', () => {
    expect(refusalOf(allowance(), 'USD', settings())).toMatchObject({ scope: 'USER', key: 'u1', reason: 'USD', limit_usd: 5, used_usd: 5, used_tokens: 12_345, period: 'MONTH' });
  });
});

describe('with no database', () => {
  it('lets the call through and counts nothing, like the feature switch beside it', async () => {
    await expect(aiLimitRefusal({ task: 'ask_duncit.chat', user_id: 'u1' })).resolves.toBeNull();
    await expect(countAiUsage(attributionNow('u1'), { cost_usd: 1, tokens: 10 })).resolves.toBeUndefined();
    expect(currentRefusal()).toBeNull();
    expect(requestIdentity.run({}, () => currentRefusal())).toBeNull();
  });
});

describe('the response plugin', () => {
  const respond = async (body: unknown) => {
    const hooks = await aiLimitPlugin.requestDidStart!({} as never);
    const response = { body } as never;
    await (hooks as { willSendResponse: (ctx: unknown) => Promise<void> }).willSendResponse({ response });
    return body as { singleResult?: { extensions?: unknown; errors?: unknown } };
  };

  it('adds nothing when no limit was met', async () => {
    const body = await respond({ kind: 'single', singleResult: { data: { a: 1 } } });
    expect(body.singleResult).toEqual({ data: { a: 1 } });
  });
});

describe('settings helpers', () => {
  it('never stops a safety check by default', () => {
    const exempt = defaultExemptTasks();
    expect(exempt).toContain('moderation.pod');
    expect(exempt).not.toContain('ask_duncit.chat');
  });

  it('clamps the report range', () => {
    expect([reportDays(), reportDays(0), reportDays(7), reportDays(400), reportDays(Number.NaN)]).toEqual([30, 30, 7, 90, 30]);
  });
});
