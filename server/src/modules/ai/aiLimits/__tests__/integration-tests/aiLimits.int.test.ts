/**
 * AI usage limits against a real database.
 *
 * What has to hold:
 *  - a person gets 5 USD a month and mWeb, native and the portals 5 USD each
 *    until an admin says otherwise; the first one used up refuses the next call;
 *  - safety checks are never refused, and limits switched off refuse nothing;
 *  - every finished call is counted once against its person, channel and app;
 *  - "used up" is announced exactly once per period, to the person and the admins;
 *  - a request is filed once, answered once, and approving gives the room;
 *  - only AI managers and Super Admins read or change limits, nobody but a Super
 *    Admin changes their own, and everybody reads only their own usage.
 */
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue({ sent: true }) }));
jest.mock('@modules/engagement/notification/notification.service', () => ({ notificationService: { create: jest.fn().mockResolvedValue(null) } }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { logs } from '@observability/log';
import { requestIdentity, type RequestIdentity } from '@observability/requestIdentity';
import { setAppTimeSettings } from '@utils/app-time';
import { sendEmail } from '@services/email/email.service';
import * as consoleLinks from '@modules/platform/portalMode/portalMode.links';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { UserModel } from '@modules/access/user/user.model';
import { OpenAiUsageLogModel } from '@modules/ai/openaiUsage/openaiUsage.model';
import { openAiUsageService } from '@modules/ai/openaiUsage/openaiUsage.service';
import { McpToolCallModel } from '@microservices/mcp/usage/usage.model';
import { AiLimitRequestModel, AiLimitRuleModel, AiLimitSettingsModel, AiUsageCounterModel } from '../../aiLimits.model';
import { attributionNow } from '../../aiLimits.attribution';
import { aiLimitRefusal, allowancesFor, countAiUsage, currentRefusal } from '../../aiLimits.guard';
import * as notify from '../../aiLimits.notify';
import { alertReached, myUsageUrl } from '../../aiLimits.notify';
import { periodKey, periodStart } from '../../aiLimits.period';
import { aiLimitPlugin } from '../../aiLimits.plugin';
import { aiLimitsResolvers } from '../../aiLimits.resolver';
import { personRows, searchPeople } from '../../aiLimits.rows';
import { clearAiLimitSettingsCache, getAiLimitSettings, saveAiLimitSettings } from '../../aiLimits.settings';
import { subscriptionCallsOf } from '../../aiLimits.subscription';

const { Query, Mutation } = aiLimitsResolvers;
const email = sendEmail as unknown as jest.Mock;
const inApp = notificationService.create as unknown as jest.Mock;

const seedUser = async (first: string, over: { email?: string | null; roles?: string[] } = {}) => {
  const _id = new Types.ObjectId();
  const address = over.email === undefined ? `${first.toLowerCase()}@duncit.com` : over.email;
  await UserModel.collection.insertOne({
    _id,
    profile: { first_name: first, last_name: 'Rao' },
    auth: address ? { email: address } : { phone: { extension: '+91', number: _id.toHexString().slice(0, 10) } },
    metadata: { status: 'ACTIVE', role_keys: over.roles ?? [] },
  });
  return _id.toHexString();
};

const manager = (id: string) => makeContext({ id, roles: ['AI_MANAGER'] });
const superAdmin = (id: string) => makeContext({ id, roles: ['SUPER_ADMIN'] });
const member = (id: string) => makeContext({ id, roles: ['USER'] });
const onMweb = (id: string): RequestIdentity => ({ surface: 'MWEB', app: 'mweb', user: { id }, user_agent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/130' });
const spend = (identity: RequestIdentity, cost: number, tokens = 100) => requestIdentity.run(identity, () => countAiUsage(attributionNow(), { cost_usd: cost, tokens }));
const ask = (identity: RequestIdentity, task = 'ask_duncit.chat') => requestIdentity.run(identity, () => aiLimitRefusal({ task }));
const codeOf = async (promise: unknown) => {
  try {
    await promise;
  } catch (error) {
    return (error as { extensions?: { code?: string } }).extensions?.code;
  }
  return 'OK';
};
/** The alerts are sent off the request, so wait until they have landed. */
const settled = async (check: () => boolean) => {
  for (let i = 0; i < 100 && !check(); i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
};
const templates = () => email.mock.calls.map(([mail]) => mail.template as string);

beforeAll(async () => {
  await Promise.all([AiLimitRequestModel.init(), AiLimitRuleModel.init(), AiUsageCounterModel.init()]);
}, 60_000);

beforeEach(() => {
  setAppTimeSettings({ time_zone: 'Asia/Kolkata' });
  clearAiLimitSettingsCache();
  email.mockResolvedValue({ sent: true });
  inApp.mockResolvedValue(null);
});

describe('settings', () => {
  it('starts with 5 USD a month for a person and for each channel, with safety checks left alone', async () => {
    const admin = await seedUser('Asha');
    expect(await Query.aiLimitSettings(null, null, manager(admin))).toMatchObject({ enabled: true, period: 'MONTH', default_user_usd: 5, default_channel_usd: 5, default_user_limit_tokens: null });
    expect((await getAiLimitSettings()).exempt_tasks).toContain('moderation.image_scan');
    expect(await AiLimitSettingsModel.countDocuments()).toBe(1);
  });

  const input = {
    enabled: true,
    period: 'DAY' as const,
    default_user_usd: 2,
    default_user_limit_tokens: 1000,
    default_channel_usd: 20,
    exempt_tasks: ['moderation.pod', 'moderation.pod'],
    email_admins: false,
    email_users: true,
    alert_emails: ['Ops@Duncit.com', 'ops@duncit.com'],
  };

  it('saves a change with who made it, and counts the new period again from the log', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    await getAiLimitSettings();
    await OpenAiUsageLogModel.create([
      { task: 'ask_duncit.chat', status: 'SUCCESS', user_id: person, channel: 'MWEB', app: 'mweb', cost_usd: 1.5, total_tokens: 300 },
      { task: 'ask_duncit.chat', status: 'SKIPPED', user_id: person, channel: 'MWEB', app: 'mweb' },
    ]);
    const saved = await Mutation.updateAiLimitSettings(null, { input }, manager(admin));
    expect(saved).toMatchObject({ period: 'DAY', exempt_tasks: ['moderation.pod'], alert_emails: ['ops@duncit.com'], updated_by_name: 'Asha Rao' });
    const key = periodKey('DAY');
    expect(await AiUsageCounterModel.findOne({ scope: 'USER', key: person, period: key }).lean()).toMatchObject({ cost_usd: 1.5, tokens: 300, calls: 1 });
    expect(await AiUsageCounterModel.findOne({ scope: 'CHANNEL', key: 'MWEB', period: key }).lean()).toMatchObject({ calls: 1 });
    expect(await AiUsageCounterModel.findOne({ scope: 'APP', key: 'mweb', period: key }).lean()).toMatchObject({ calls: 1 });
  });

  it('counts a whole period again when counting began before it, and writes nothing when nobody used AI', async () => {
    const admin = await seedUser('Asha');
    await getAiLimitSettings();
    await AiLimitSettingsModel.collection.updateOne({}, { $set: { created_at: new Date('2020-01-01') } });
    clearAiLimitSettingsCache();
    await saveAiLimitSettings(input, admin);
    expect(await AiUsageCounterModel.countDocuments()).toBe(0);
  });

  it('does not count again when the period stays', async () => {
    const admin = await seedUser('Asha');
    await saveAiLimitSettings({ ...input, period: 'MONTH', default_user_limit_tokens: null }, admin);
    await saveAiLimitSettings({ ...input, period: 'MONTH' }, admin);
    expect(await AiUsageCounterModel.countDocuments()).toBe(0);
  });

  it('refuses a bad value with the field it is about', async () => {
    const admin = await seedUser('Asha');
    for (const [over, field] of [
      [{ default_user_usd: -1 }, 'default_user_usd'],
      [{ default_channel_usd: 1e9 }, 'default_channel_usd'],
      [{ exempt_tasks: ['nope'] }, 'exempt_tasks'],
      [{ alert_emails: ['not-an-email'] }, 'alert_emails.0'],
    ] as const) {
      const error = await saveAiLimitSettings({ ...input, ...over } as never, admin).catch((e: unknown) => e as { extensions: { code: string; fields: Record<string, string> } });
      expect((error as { extensions: { code: string } }).extensions.code).toBe('BAD_USER_INPUT');
      expect(Object.keys((error as { extensions: { fields: object } }).extensions.fields)).toEqual([field]);
    }
  });
});

describe('the guard', () => {
  it('refuses the next call once a person has used their 5 USD, and says so on the request', async () => {
    const person = await seedUser('Meera');
    await spend(onMweb(person), 4.99);
    expect(await ask(onMweb(person))).toBeNull();
    await spend(onMweb(person), 0.02);
    await requestIdentity.run(onMweb(person), async () => {
      const refusal = await aiLimitRefusal({ task: 'ask_duncit.chat' });
      expect(refusal).toMatchObject({ scope: 'USER', key: person, reason: 'USD', limit_usd: 5, used_usd: 5.01 });
      expect(currentRefusal()).toEqual(refusal);
    });
    expect(await AiUsageCounterModel.findOne({ scope: 'USER', key: person }).lean()).toMatchObject({ calls: 2, blocked_calls: 1 });
  });

  it('refuses everybody on a channel once its budget is gone, and nobody on another', async () => {
    const [one, two] = [await seedUser('Meera'), await seedUser('Kabir')];
    await AiLimitRuleModel.create({ scope: 'USER', key: one, unlimited: true });
    await spend(onMweb(one), 5);
    expect(await ask(onMweb(two))).toMatchObject({ scope: 'CHANNEL', key: 'MWEB' });
    expect(await ask({ surface: 'NATIVE', user: { id: two } })).toBeNull();
    expect(await ask({ surface: 'PORTAL', app: 'crm', user: { id: two } })).toBeNull();
  });

  it('refuses an app that has a limit of its own, and one that is switched off', async () => {
    const person = await seedUser('Meera');
    const crm: RequestIdentity = { surface: 'PORTAL', app: 'crm', user: { id: person } };
    await AiLimitRuleModel.create({ scope: 'APP', key: 'crm', limit_usd: 1 });
    await spend(crm, 1);
    expect(await ask(crm)).toMatchObject({ scope: 'APP', key: 'crm' });
    await AiLimitRuleModel.updateOne({ scope: 'APP', key: 'crm' }, { $set: { limit_usd: null, blocked: true } });
    expect(await ask(crm)).toMatchObject({ reason: 'BLOCKED' });
  });

  it('never refuses a safety check, background work, or anything while limits are off', async () => {
    const person = await seedUser('Meera');
    await spend(onMweb(person), 9);
    expect(await ask(onMweb(person), 'moderation.image_scan')).toBeNull();
    expect(await ask({})).toBeNull();
    await AiLimitSettingsModel.updateOne({}, { $set: { enabled: false } });
    clearAiLimitSettingsCache();
    expect(await ask(onMweb(person))).toBeNull();
  });

  it('refuses a job running for a person outside any request', async () => {
    const person = await seedUser('Meera');
    await spend(onMweb(person), 5);
    expect(await aiLimitRefusal({ task: 'ask_duncit.chat', user_id: person })).toMatchObject({ scope: 'USER', key: person });
  });

  it('switches one person off whatever is left, without an email about it', async () => {
    const person = await seedUser('Meera');
    await AiLimitRuleModel.create({ scope: 'USER', key: person, blocked: true });
    expect(await ask(onMweb(person))).toMatchObject({ reason: 'BLOCKED' });
    expect(email).not.toHaveBeenCalled();
  });

  it('lets the call through when the limits cannot be read, and logs it', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    const broken = jest.spyOn(AiLimitRuleModel, 'find').mockImplementation(() => {
      throw new Error('db down');
    });
    expect(await ask(onMweb(await seedUser('Meera')))).toBeNull();
    await spend(onMweb('x'), 1);
    expect(warn).toHaveBeenCalledWith('aiLimits', 'guard', expect.objectContaining({ task: 'ask_duncit.chat' }));
    expect(warn).toHaveBeenCalledWith('aiLimits', 'count', expect.objectContaining({ channel: 'MWEB' }));
    broken.mockRestore();
    warn.mockRestore();
  });

  it('puts the refusal on the response and on its first error', async () => {
    const person = await seedUser('Meera');
    await spend(onMweb(person), 6);
    await requestIdentity.run(onMweb(person), async () => {
      await aiLimitRefusal({ task: 'ask_duncit.chat' });
      const hooks = (await aiLimitPlugin.requestDidStart!({} as never)) as { willSendResponse: (ctx: unknown) => Promise<void> };
      const failed = { data: null, errors: [{ message: 'no', extensions: { code: 'AI_UPSTREAM_ERROR' } }, { message: 'second' }] as unknown[], extensions: { kept: 1 } as Record<string, unknown> };
      await hooks.willSendResponse({ response: { body: { kind: 'single', singleResult: failed } } });
      expect(failed.extensions).toMatchObject({ kept: 1, ai_limit: { scope: 'USER', reason: 'USD' } });
      expect(failed.errors[0]).toMatchObject({ extensions: { code: 'AI_UPSTREAM_ERROR', ai_limit: { key: person } } });
      expect(failed.errors[1]).toEqual({ message: 'second' });
      const quiet = { data: {}, extensions: undefined as unknown };
      await hooks.willSendResponse({ response: { body: { kind: 'single', singleResult: quiet } } });
      expect(quiet).toMatchObject({ extensions: { ai_limit: { scope: 'USER' } } });
      const streamed = { kind: 'incremental' };
      await hooks.willSendResponse({ response: { body: streamed } });
      expect(streamed).toEqual({ kind: 'incremental' });
    });
  });
});

describe('counting', () => {
  it('stamps each usage row with who, where and on what, and counts it once', async () => {
    const person = await seedUser('Meera');
    await openAiUsageService.upsertPrice({ model: 'm1', input_per_1m: 1, output_per_1m: 1 });
    const row = { task: 'ask_duncit.chat', task_label: '', module: '', detail: '', model: 'm1', http_status: 200, prompt_tokens: 500_000, completion_tokens: 500_000, total_tokens: 1_000_000, duration_ms: 1, request_preview: '', response_preview: '', error_message: '' };
    await requestIdentity.run(onMweb(person), () => openAiUsageService.recordUsage({ ...row, status: 'SUCCESS' }));
    await requestIdentity.run(onMweb(person), () => openAiUsageService.recordUsage({ ...row, status: 'SKIPPED', total_tokens: 0 }));
    const page = await openAiUsageService.logsTable({ filters: [{ field: 'app', op: 'eq', value: 'mweb' }] });
    expect(page.rows[0]).toMatchObject({ user_id: person, user_name: 'Meera Rao', channel: 'MWEB', app: 'mweb', app_name: 'mWeb', platform: 'WEB', device: 'Chrome on Windows' });
    expect((await openAiUsageService.log(page.rows[0].id))?.user_name).toBe('Meera Rao');
    expect(await AiUsageCounterModel.findOne({ scope: 'USER', key: person }).lean()).toMatchObject({ cost_usd: 1, tokens: 1_000_000, calls: 1 });
    expect(await AiUsageCounterModel.findOne({ scope: 'CHANNEL', key: 'MWEB' }).lean()).toMatchObject({ calls: 1 });
  });

  it('keeps a background call with no person on it', async () => {
    await requestIdentity.run({}, () =>
      openAiUsageService.recordUsage({ task: 'platform.release_notes', task_label: '', module: '', detail: '', model: 'm1', status: 'SUCCESS', http_status: 200, prompt_tokens: 0, completion_tokens: 0, total_tokens: 0, duration_ms: 1, request_preview: '', response_preview: '', error_message: '' }),
    );
    const [row] = (await openAiUsageService.logsTable()).rows;
    expect(row).toMatchObject({ user_id: null, user_name: '', channel: 'SYSTEM', app_name: 'Background work' });
    expect((await openAiUsageService.log(row.id))?.user_name).toBe('');
  });
});

describe('the alerts', () => {
  it('tells the person and the admins once, whoever notices first', async () => {
    const person = await seedUser('Meera');
    const admin = await seedUser('Asha', { roles: ['AI_MANAGER'] });
    const boss = await seedUser('Kabir', { roles: ['SUPER_ADMIN'] });
    await getAiLimitSettings();
    await AiLimitSettingsModel.updateOne({}, { $set: { alert_emails: ['ops@duncit.com', 'asha@duncit.com'] } });
    clearAiLimitSettingsCache();
    // The call that uses it up announces it; the refused ones after it stay quiet.
    await spend(onMweb(person), 5);
    await ask(onMweb(person));
    await ask(onMweb(person));
    // A call that was already in flight lands after it.
    await spend(onMweb(person), 0.5);
    // Both the person's 5 USD and mWeb's 5 USD went with that call.
    await settled(() => email.mock.calls.length >= 7 && inApp.mock.calls.length >= 3);
    expect(templates().filter((name) => name === 'ai-limit-reached')).toHaveLength(1);
    const adminMails = email.mock.calls.map(([mail]) => mail).filter((mail) => mail.template === 'ai-limit-reached-admin');
    expect(adminMails.filter((mail) => mail.vars.owner === 'Meera Rao (meera@duncit.com)').map((mail) => mail.to).sort()).toEqual(['asha@duncit.com', 'kabir@duncit.com', 'ops@duncit.com']);
    expect(adminMails.filter((mail) => mail.vars.owner === 'mWeb')).toHaveLength(3);
    const own = email.mock.calls.map(([mail]) => mail).find((mail) => mail.template === 'ai-limit-reached');
    expect(own).toMatchObject({ to: 'meera@duncit.com', category: 'transactional', vars: expect.objectContaining({ used: '$5.00', limit: '$5.00' }) });
    expect(own.vars.usage_url).toMatch(/\/account\/ai-usage$/);
    const told = inApp.mock.calls.map(([note]) => note.target_user_ids as string[]);
    expect(told).toContainEqual([person]);
    expect(told.some((ids) => ids.includes(admin) && ids.includes(boss))).toBe(true);
  });

  it('also announces it from the refusal, when the limit was lowered under what is used', async () => {
    const person = await seedUser('Meera');
    await seedUser('Asha', { roles: ['AI_MANAGER'] });
    await spend(onMweb(person), 2);
    await AiLimitRuleModel.create({ scope: 'USER', key: person, limit_usd: 1 });
    await ask(onMweb(person));
    await settled(() => templates().includes('ai-limit-reached'));
    expect(templates().filter((name) => name === 'ai-limit-reached')).toHaveLength(1);
    expect((await AiUsageCounterModel.findOne({ scope: 'USER', key: person }).lean())?.reached_at).toBeInstanceOf(Date);
  });

  it('logs an alert that could not be started, and leaves the call answered', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    const broken = jest.spyOn(notify, 'alertReached').mockImplementation(() => {
      throw new Error('notifier down');
    });
    const person = await seedUser('Meera');
    await spend(onMweb(person), 2);
    await AiLimitRuleModel.create({ scope: 'USER', key: person, limit_usd: 1 });
    expect(await ask(onMweb(person))).toMatchObject({ reason: 'USD' });
    await settled(() => warn.mock.calls.some(([, what]) => what === 'announce'));
    expect(warn).toHaveBeenCalledWith('aiLimits', 'announce', expect.objectContaining({ error: expect.any(Error) }));
    broken.mockRestore();
    warn.mockRestore();
  });

  it('still tells the admins when the AI console has no address here', async () => {
    const link = jest.spyOn(consoleLinks, 'consoleUrl').mockReturnValue(null);
    await seedUser('Asha', { roles: ['AI_MANAGER'] });
    const base = await getAiLimitSettings();
    const [row] = await allowancesFor([{ scope: 'CHANNEL', key: 'MWEB' }], base);
    alertReached(row, base);
    await settled(() => email.mock.calls.length > 0);
    expect(email.mock.calls[0][0].vars.review_url).toBe('/limits/apps');
    link.mockRestore();
  });

  it('tells a person with no email address in the app only', async () => {
    const silent = await seedUser('Tara', { email: null });
    const base = await getAiLimitSettings();
    const [row] = await allowancesFor([{ scope: 'USER', key: silent }], base);
    alertReached(row, { ...base, email_admins: false });
    await settled(() => inApp.mock.calls.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(inApp.mock.calls.map(([note]) => note.target_user_ids)).toEqual([[silent]]);
    expect(email).not.toHaveBeenCalled();
  });

  it('emails the extra addresses even when nobody holds an AI role', async () => {
    const base = await getAiLimitSettings();
    const [row] = await allowancesFor([{ scope: 'CHANNEL', key: 'MWEB' }], base);
    alertReached(row, { ...base, alert_emails: ['ops@duncit.com'] });
    await settled(() => email.mock.calls.length > 0);
    expect(email.mock.calls.map(([mail]) => [mail.to, mail.vars.name])).toEqual([['ops@duncit.com', 'there']]);
    expect(inApp).not.toHaveBeenCalled();
  });

  it('skips the emails that are switched off, an account with no address, and survives a failed notice', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    const silent = await seedUser('Tara', { email: null });
    await seedUser('Asha', { roles: ['AI_MANAGER'] });
    inApp.mockRejectedValue(new Error('push down'));
    email.mockRejectedValue(new Error('smtp down'));
    const base = await getAiLimitSettings();
    const [row] = await allowancesFor([{ scope: 'USER', key: silent }], base);
    alertReached(row, { ...base, email_admins: false, email_users: false });
    await settled(() => warn.mock.calls.length >= 2);
    expect(email).not.toHaveBeenCalled();
    alertReached({ ...row, scope: 'APP', key: 'crm', limit_usd: null, limit_tokens: 500 }, base);
    await settled(() => warn.mock.calls.some(([, what]) => what === 'email'));
    expect(warn).toHaveBeenCalledWith('aiLimits', 'in-app', expect.objectContaining({ notice: 'reached-admin' }));
    expect(warn).toHaveBeenCalledWith('aiLimits', 'email', expect.objectContaining({ template: 'ai-limit-reached-admin' }));
    // An id that is not an account is nobody to tell.
    alertReached({ ...row, key: 'gone' }, { ...base, email_admins: false });
    await new Promise((resolve) => setTimeout(resolve, 100));
    warn.mockRestore();
  });

  it('logs a notice that fails before it could be sent', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined as never);
    const find = jest.spyOn(UserModel, 'find').mockImplementation(() => {
      throw new Error('users unreadable');
    });
    const base = await getAiLimitSettings();
    const [row] = await allowancesFor([{ scope: 'CHANNEL', key: 'MWEB' }], base);
    alertReached(row, base);
    await settled(() => warn.mock.calls.length > 0);
    expect(warn).toHaveBeenCalledWith('aiLimits', 'alert-reached', expect.objectContaining({ error: expect.any(Error) }));
    find.mockRestore();
    warn.mockRestore();
  });

  it('links a person to the page of the app they are in', async () => {
    expect(await myUsageUrl({ channel: 'PORTAL', app: 'crm' })).toMatch(/crm.*\/profile\?selectedtab=ai-usage$/);
    expect(await myUsageUrl({ channel: 'PORTAL', app: 'crm-app' })).toMatch(/crm.*\/profile\?selectedtab=ai-usage$/);
    expect(await myUsageUrl({ channel: 'PORTAL', app: 'mcp-apps' })).toContain('ai-usage');
    expect(await myUsageUrl({ channel: 'NATIVE', app: 'native' })).toMatch(/\/account\/ai-usage$/);
  });
});

describe('what an admin does', () => {
  it('sets, extends, switches off and resets a limit', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    const target = { scope: 'USER', key: person };
    expect(await Mutation.setAiLimit(null, { input: { ...target, limit_usd: 12, limit_tokens: 5000, note: ' campaign ' } }, manager(admin))).toMatchObject({
      name: 'Meera Rao',
      email: 'meera@duncit.com',
      limit_usd: 12,
      limit_tokens: 5000,
      custom: true,
      note: 'campaign',
      updated_by_name: 'Asha Rao',
    });
    expect(await Mutation.addAiLimitExtra(null, { ...target, amount_usd: 3 }, manager(admin))).toMatchObject({ limit_usd: 15, bonus_usd: 3, note: 'campaign' });
    expect(await Mutation.addAiLimitExtra(null, { ...target, amount_usd: 2, note: 'again' }, manager(admin))).toMatchObject({ limit_usd: 17, bonus_usd: 5, note: 'again' });
    expect(await Mutation.setAiLimitBlocked(null, { ...target, blocked: true, note: 'abuse' }, manager(admin))).toMatchObject({ state: 'BLOCKED', note: 'abuse' });
    expect(await Mutation.setAiLimitBlocked(null, { ...target, blocked: false }, manager(admin))).toMatchObject({ state: 'OK', note: 'abuse' });
    expect(await Mutation.setAiLimit(null, { input: { ...target } }, manager(admin))).toMatchObject({ limit_tokens: null, custom: false, note: '' });
    expect(await Mutation.setAiLimit(null, { input: { ...target, unlimited: true, limit_usd: 9 } }, manager(admin))).toMatchObject({ state: 'UNLIMITED', limit_usd: null });
    expect(await Mutation.resetAiLimit(null, target, manager(admin))).toMatchObject({ limit_usd: 5, custom: false, bonus_usd: 0, note: '' });
    expect(await AiLimitRuleModel.countDocuments()).toBe(0);
  });

  it('drops extra left over from an earlier period', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    await AiLimitRuleModel.create({ scope: 'USER', key: person, bonus_usd: 40, bonus_period: '2020-01' });
    expect(await Mutation.addAiLimitExtra(null, { scope: 'USER', key: person, amount_usd: 1 }, manager(admin))).toMatchObject({ limit_usd: 6, bonus_usd: 1 });
  });

  it('opens the alert again once there is room', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    await spend(onMweb(person), 5);
    expect((await AiUsageCounterModel.findOne({ scope: 'USER', key: person }).lean())?.reached_at).not.toBeNull();
    await Mutation.setAiLimit(null, { input: { scope: 'USER', key: person, limit_usd: 5 } }, manager(admin));
    expect((await AiUsageCounterModel.findOne({ scope: 'USER', key: person }).lean())?.reached_at).not.toBeNull();
    await Mutation.setAiLimit(null, { input: { scope: 'USER', key: person, limit_usd: 10 } }, manager(admin));
    expect((await AiUsageCounterModel.findOne({ scope: 'USER', key: person }).lean())?.reached_at).toBeNull();
  });

  it('refuses a target that does not exist and an amount out of bounds', async () => {
    const admin = await seedUser('Asha');
    const set = (input: object) => codeOf(Mutation.setAiLimit(null, { input: input as never }, manager(admin)));
    expect(await set({ scope: 'TEAM', key: 'x', limit_usd: 1 })).toBe('BAD_USER_INPUT');
    expect(await set({ scope: 'CHANNEL', key: 'FAX', limit_usd: 1 })).toBe('BAD_USER_INPUT');
    expect(await set({ scope: 'APP', key: 'mweb', limit_usd: 1 })).toBe('BAD_USER_INPUT');
    expect(await set({ scope: 'USER', key: 'nope', limit_usd: 1 })).toBe('NOT_FOUND');
    expect(await set({ scope: 'USER', key: new Types.ObjectId().toHexString(), limit_usd: 1 })).toBe('NOT_FOUND');
    expect(await set({ scope: 'APP', key: 'crm', limit_usd: -1 })).toBe('BAD_USER_INPUT');
    expect(await set({ scope: 'APP', key: 'crm', limit_tokens: 1.5 })).toBe('BAD_USER_INPUT');
    expect(await codeOf(Mutation.addAiLimitExtra(null, { scope: 'APP', key: 'crm', amount_usd: 0 }, manager(admin)))).toBe('BAD_USER_INPUT');
    expect(await codeOf(Mutation.setAiLimitBlocked(null, { scope: 'APP', key: 'crm', blocked: true, note: 'x'.repeat(301) }, manager(admin)))).toBe('BAD_USER_INPUT');
    expect(await AiLimitRuleModel.countDocuments()).toBe(0);
  });

  it('stops a manager changing their own limit, and lets a Super Admin', async () => {
    const own = await seedUser('Asha');
    const target = { scope: 'USER', key: own };
    expect(await codeOf(Mutation.setAiLimit(null, { input: { ...target, unlimited: true } }, manager(own)))).toBe('FORBIDDEN');
    expect(await codeOf(Mutation.addAiLimitExtra(null, { ...target, amount_usd: 1 }, manager(own)))).toBe('FORBIDDEN');
    expect(await codeOf(Mutation.setAiLimitBlocked(null, { ...target, blocked: false }, manager(own)))).toBe('FORBIDDEN');
    expect(await codeOf(Mutation.resetAiLimit(null, target, manager(own)))).toBe('FORBIDDEN');
    expect(await Mutation.setAiLimit(null, { input: { ...target, unlimited: true } }, superAdmin(own))).toMatchObject({ state: 'UNLIMITED' });
  });

  it('shows the whole picture', async () => {
    const admin = await seedUser('Asha');
    const [near, over, off, quiet] = [await seedUser('Meera'), await seedUser('Kabir'), await seedUser('Tara'), await seedUser('Dev')];
    await spend({ surface: 'PORTAL', app: 'crm', user: { id: near } }, 4.2);
    await spend({ surface: 'NATIVE', user: { id: over } }, 6);
    await ask({ surface: 'NATIVE', user: { id: over } });
    await AiLimitRuleModel.create([{ scope: 'USER', key: off, blocked: true }, { scope: 'USER', key: quiet, limit_usd: 9 }]);
    await AiLimitRequestModel.create({ user_id: over, scope: 'USER', key: over, requested_usd: 5, reason: 'more please, campaign' });
    await OpenAiUsageLogModel.create({ task: 'ask_duncit.chat', status: 'SUCCESS', model: 'mystery', priced: false, total_tokens: 5 });
    const overview = await Query.aiLimitsOverview(null, null, manager(admin));
    expect(overview).toMatchObject({ used_usd: 10.2, calls: 2, blocked_calls: 1, people_total: 2, people_near: 1, people_reached: 1, people_blocked: 1, pending_requests: 1, unpriced_models: ['mystery'] });
    expect(overview.top_people[0]).toMatchObject({ key: over, state: 'REACHED' });
    expect(overview.channels.map((row) => [row.key, row.limit_usd, row.state])).toEqual([
      ['MWEB', 5, 'OK'],
      ['NATIVE', 5, 'REACHED'],
      ['PORTAL', 5, 'NEAR'],
      ['SYSTEM', null, 'UNLIMITED'],
      ['OTHER', null, 'UNLIMITED'],
    ]);
    const places = await Query.aiLimitPlaces(null, null, manager(admin));
    expect(places.apps[0]).toMatchObject({ key: 'crm', name: 'CRM', used_usd: 4.2 });
    expect(await Query.aiLimitAllowance(null, { scope: 'CHANNEL', key: 'NATIVE' }, manager(admin))).toMatchObject({ name: 'Native app', used_usd: 6 });
    expect(await Query.aiLimitAllowance(null, { scope: 'APP', key: 'mcp-apps' }, manager(admin))).toMatchObject({ used_usd: 0, last_used_at: null });
  });

  it('lists people, filtered and sorted, and finds somebody to set a limit for', async () => {
    const admin = await seedUser('Asha');
    const [one, two] = [await seedUser('Meera'), await seedUser('Kabir')];
    await spend({ surface: 'PORTAL', app: 'crm', user: { id: one } }, 1);
    await spend({ surface: 'PORTAL', app: 'crm', user: { id: two } }, 2);
    await AiLimitRuleModel.create({ scope: 'USER', key: 'deleted-account', limit_usd: 1 });
    const all = await Query.aiLimitPeopleTable(null, {}, manager(admin));
    expect(all.rows.map((row) => row.key)).toEqual([two, one, 'deleted-account']);
    expect(all.rows[2]).toMatchObject({ name: '', email: '' });
    const found = await Query.aiLimitPeopleTable(null, { query: { search: 'meera' } }, manager(admin));
    expect(found.rows.map((row) => row.key)).toEqual([one]);
    const custom = await Query.aiLimitPeopleTable(null, { query: { filters: [{ field: 'custom', op: 'is_true' }] } }, manager(admin));
    expect(custom.total).toBe(1);
    expect(await Query.aiLimitFindPeople(null, { search: 'k' }, manager(admin))).toEqual([]);
    expect(await Query.aiLimitFindPeople(null, { search: 'kab' }, manager(admin))).toEqual([{ id: two, name: 'Kabir Rao', email: 'kabir@duncit.com', photo: '' }]);
    expect(await searchPeople('(((')).toEqual([]);
    // An account with only an email is found by it, and shown with no name.
    await UserModel.collection.insertOne({ _id: new Types.ObjectId(), auth: { email: 'zed@duncit.com' }, metadata: { status: 'ACTIVE' } });
    await UserModel.collection.insertOne({ _id: new Types.ObjectId(), profile: { first_name: 'Zedphone' }, metadata: { status: 'ACTIVE' } });
    expect((await searchPeople('zed')).map(({ name, email: address }) => [name, address])).toEqual([['', 'zed@duncit.com'], ['Zedphone', '']]);
    expect(await personRows(await getAiLimitSettings())).toHaveLength(3);
  });
});

describe('history', () => {
  it('rolls usage up by person, app, device, feature and model, with every day in the series', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    const nameless = new Types.ObjectId().toHexString();
    const row = { status: 'SUCCESS', model: 'm1', priced: true };
    await OpenAiUsageLogModel.create([
      { ...row, task: 'ask_duncit.chat', user_id: person, channel: 'MWEB', app: 'mweb', platform: 'WEB', device: 'Chrome on Windows', cost_usd: 1, total_tokens: 10 },
      { ...row, task: 'ask_duncit.chat', user_id: person, channel: 'NATIVE', app: 'native', platform: 'ANDROID', device: 'Duncit app on Android', cost_usd: 2, total_tokens: 20 },
      { ...row, task: 'retired.task', user_id: nameless, channel: 'PORTAL', app: 'crm', cost_usd: 0.5, total_tokens: 5 },
      { ...row, task: 'ask_duncit.chat', status: 'SKIPPED', user_id: person, channel: 'MWEB', app: 'mweb' },
      { ...row, task: 'platform.release_notes', cost_usd: 0.1, total_tokens: 1, platform: 'FRIDGE' },
    ]);
    const report = await Query.aiUsageReport(null, { range_days: 3 }, manager(admin));
    expect(report).toMatchObject({ range_days: 3, calls: 4, skipped_calls: 1, total_tokens: 36, cost_usd: 3.6 });
    expect(report.by_person[0]).toMatchObject({ key: person, name: 'Meera Rao', detail: 'meera@duncit.com', calls: 2, skipped_calls: 1, cost_usd: 3 });
    expect(report.by_person[1]).toMatchObject({ key: nameless, name: '', detail: '' });
    expect(report.by_app.map((r) => r.name)).toEqual(expect.arrayContaining(['Native app', 'mWeb', 'CRM', '']));
    expect(report.by_channel.map((r) => r.name)).toContain('Portals');
    expect(report.by_device.map((r) => r.name)).toEqual(['Duncit app on Android', 'Chrome on Windows']);
    expect(report.by_platform.map((r) => r.name)).toEqual(['Android', 'Web browser', '']);
    expect(report.by_feature.map((r) => [r.key, r.name])).toContainEqual(['retired.task', 'retired.task']);
    expect(report.by_feature[0]).toMatchObject({ key: 'ask_duncit.chat', detail: 'Ask Duncit' });
    expect(report.by_model[0]).toMatchObject({ key: 'm1' });
    expect(report.series.length).toBeGreaterThanOrEqual(3);
    expect(report.series.reduce((total, point) => total + point.calls, 0)).toBe(4);
    const narrow = await Query.aiUsageReport(null, { user_id: person, channel: 'MWEB', app: 'mweb' }, manager(admin));
    expect(narrow).toMatchObject({ calls: 1, cost_usd: 1 });
    const none = await Query.aiUsageReport(null, { app: 'legal' }, manager(admin));
    expect(none).toMatchObject({ calls: 0, skipped_calls: 0, total_tokens: 0, cost_usd: 0, by_person: [] });
  });

  it('names a person by email when they have no name', async () => {
    const admin = await seedUser('Asha');
    const _id = new Types.ObjectId();
    await UserModel.collection.insertOne({ _id, auth: { email: 'plain@duncit.com' }, metadata: { status: 'ACTIVE' } });
    await OpenAiUsageLogModel.create({ task: 'ask_duncit.chat', status: 'SUCCESS', user_id: _id.toHexString() });
    // A row from before the app was kept has no such field at all.
    await OpenAiUsageLogModel.collection.insertOne({ task: 'ask_duncit.chat', status: 'SUCCESS', cost_usd: 9, total_tokens: 0, created_at: new Date() });
    const report = await Query.aiUsageReport(null, {}, manager(admin));
    expect(report.by_person[0]).toMatchObject({ name: 'plain@duncit.com', detail: '' });
    expect(report.by_app[0]).toMatchObject({ key: '', name: '', cost_usd: 9 });
  });
});

describe('people’s own subscriptions', () => {
  const call = (user: string, over: Record<string, unknown> = {}) => ({
    user_id: new Types.ObjectId(user),
    connection_id: new Types.ObjectId(),
    client_name: 'Claude',
    endpoint: 'gateway',
    tool: 'crm_leads',
    category: 'crm',
    kind: 'QUERY',
    risk: 'READ',
    status: 'OK',
    duration_ms: 5,
    input_tokens: 10,
    output_tokens: 90,
    ...over,
  });

  it('counts only calls a connected AI app made, and what they still cost Duncit', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    const gone = new Types.ObjectId().toHexString();
    await McpToolCallModel.create([
      call(person),
      call(person, { tool: 'crm_tasks', status: 'ERROR' }),
      call(gone, { client_name: 'ChatGPT', category: 'finance' }),
      // Ask Duncit runs the same tools on Duncit's own tokens: not a subscription.
      call(person, { connection_id: null, client_name: 'Ask Duncit' }),
    ]);
    await OpenAiUsageLogModel.create({ task: 'reels.ideas', status: 'SUCCESS', app: 'mcp-apps', channel: 'PORTAL', user_id: person, cost_usd: 0.25 });
    const report = await Query.aiSubscriptionReport(null, {}, manager(admin));
    expect(report).toMatchObject({ calls: 3, people: 2, estimated_tokens: 300, duncit_cost_usd: 0.25 });
    expect(report.by_person[0]).toMatchObject({ user_id: person, name: 'Meera Rao', client_name: 'Claude', calls: 2, failed_calls: 1, tools_used: 2, estimated_tokens: 200 });
    expect(report.by_person[1]).toMatchObject({ name: '', email: '', client_name: 'ChatGPT' });
    expect(report.by_client.map((row) => row.key).sort()).toEqual(['ChatGPT', 'Claude']);
    expect(report.by_area.map((row) => row.key).sort()).toEqual(['crm', 'finance']);
    expect(report.series.reduce((total, point) => total + point.calls, 0)).toBe(3);
    const mine = await Query.myAiUsage(null, {}, member(person));
    expect(mine).toMatchObject({ subscription_calls: 2, subscription_estimated_tokens: 200 });
  });

  it('reads as nothing when nobody connected one', async () => {
    const admin = await seedUser('Asha');
    expect(await Query.aiSubscriptionReport(null, { range_days: 7 }, manager(admin))).toMatchObject({ calls: 0, people: 0, estimated_tokens: 0, duncit_cost_usd: 0, by_person: [] });
    expect((await Query.aiLimitsOverview(null, null, manager(admin))).subscription).toEqual({ calls: 0, people: 0, estimated_tokens: 0, duncit_cost_usd: 0 });
    expect(await subscriptionCallsOf('not-an-id', new Date(0))).toEqual({ calls: 0, estimated_tokens: 0 });
  });
});

describe('asking for more', () => {
  const input = { amount_usd: 10, reason: 'Writing the December campaign' };
  const request = (person: string, over: Partial<typeof input> = {}) => requestIdentity.run(onMweb(person), () => Mutation.requestMoreAiUsage(null, { input: { ...input, ...over } }, member(person)));

  it('files one request about whatever stopped them, emails the admins, and shows it to the person', async () => {
    const person = await seedUser('Meera');
    await seedUser('Asha', { roles: ['AI_MANAGER'] });
    const filed = await request(person, { reason: '  Writing <b>the</b> December campaign  ' });
    expect(filed).toMatchObject({ user_name: 'Meera Rao', scope: 'USER', key: person, requested_usd: 10, limit_usd: 5, used_usd: 0, status: 'PENDING', channel: 'MWEB', app_name: 'mWeb' });
    await settled(() => templates().includes('ai-limit-requested'));
    const mail = email.mock.calls.map(([m]) => m).find((m) => m.template === 'ai-limit-requested');
    expect(mail).toMatchObject({ to: 'asha@duncit.com', category: 'internal' });
    // What a person typed goes into the email escaped.
    expect(mail.vars.reason).toBe('Writing &lt;b&gt;the&lt;/b&gt; December campaign');
    expect(await codeOf(request(person))).toBe('CONFLICT');
    expect(await Query.myAiUsage(null, {}, member(person))).toMatchObject({ pending_request: { id: filed.id }, requests: [{ id: filed.id }] });
  });

  it('is filed by somebody with no limit too', async () => {
    const person = await seedUser('Meera');
    await seedUser('Asha', { roles: ['AI_MANAGER'] });
    await AiLimitRuleModel.create({ scope: 'USER', key: person, unlimited: true });
    expect(await request(person)).toMatchObject({ limit_usd: null });
    await settled(() => templates().includes('ai-limit-requested'));
    expect(email.mock.calls.map(([m]) => m).find((m) => m.template === 'ai-limit-requested').vars.limit).toBe('No limit');
  });

  it('is about the channel when that is what ran out', async () => {
    const [one, two] = [await seedUser('Meera'), await seedUser('Kabir')];
    await AiLimitRuleModel.create({ scope: 'USER', key: one, unlimited: true });
    await spend(onMweb(one), 5);
    expect(await request(two)).toMatchObject({ scope: 'CHANNEL', key: 'MWEB', used_usd: 5 });
    const mine = await requestIdentity.run(onMweb(two), () => Query.myAiUsage(null, {}, member(two)));
    expect(mine).toMatchObject({ can_use: false, stopped_by: 'CHANNEL', stopped_name: 'mWeb', state: 'OK' });
  });

  it('refuses an empty reason, a zero amount, and passes other failures on', async () => {
    const person = await seedUser('Meera');
    expect(await codeOf(request(person, { reason: 'short' }))).toBe('BAD_USER_INPUT');
    expect(await codeOf(request(person, { amount_usd: 0 }))).toBe('BAD_USER_INPUT');
    const create = jest.spyOn(AiLimitRequestModel, 'create').mockRejectedValueOnce(new Error('db down') as never);
    await expect(request(person)).rejects.toThrow('db down');
    create.mockRejectedValueOnce(null as never);
    await expect(request(person)).rejects.toBeNull();
    create.mockRestore();
  });

  const file = async (person: string, over: Record<string, unknown> = {}) =>
    String((await AiLimitRequestModel.create({ user_id: person, scope: 'USER', key: person, requested_usd: 10, reason: 'Writing the campaign', channel: 'MWEB', app: 'mweb', ...over }))._id);

  it('approves for this period: the room is there at once and the person is emailed', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    await spend(onMweb(person), 5);
    await AiLimitRuleModel.create({ scope: 'CHANNEL', key: 'MWEB', unlimited: true });
    expect(await ask(onMweb(person))).not.toBeNull();
    const id = await file(person);
    const answer = await Mutation.decideAiLimitRequest(null, { id, input: { approve: true, note: 'ok' } }, manager(admin));
    expect(answer).toMatchObject({ still_stopped: false, request: { status: 'APPROVED', granted_usd: 10, grant_mode: 'THIS_PERIOD', decided_by_name: 'Asha Rao', decision_note: 'ok' } });
    expect(await ask(onMweb(person))).toBeNull();
    await settled(() => templates().includes('ai-limit-decided'));
    const mail = email.mock.calls.map(([m]) => m).find((m) => m.template === 'ai-limit-decided');
    expect(mail).toMatchObject({ to: 'meera@duncit.com', vars: expect.objectContaining({ decision: 'Approved', given: '$10.00' }) });
    expect(await codeOf(Mutation.decideAiLimitRequest(null, { id, input: { approve: true } }, manager(admin)))).toBe('CONFLICT');
    // Answered twice, given once.
    expect((await AiLimitRuleModel.findOne({ scope: 'USER', key: person }).lean())?.bonus_usd).toBe(10);
  });

  it('approves for good, for another amount', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    const id = await file(person);
    await Mutation.decideAiLimitRequest(null, { id, input: { approve: true, amount_usd: 3, mode: 'ALWAYS' } }, manager(admin));
    expect(await Query.aiLimitAllowance(null, { scope: 'USER', key: person }, manager(admin))).toMatchObject({ limit_usd: 8, bonus_usd: 0, custom: true });
    await settled(() => templates().includes('ai-limit-decided'));
    expect(email.mock.calls.map(([m]) => m).find((m) => m.template === 'ai-limit-decided').vars).toMatchObject({ valid_for: 'Every period from now on', note: '-' });
    // Raising an app that had no ceiling starts one at what was given.
    const appRequest = await file(person, { scope: 'APP', key: 'crm' });
    await Mutation.decideAiLimitRequest(null, { id: appRequest, input: { approve: true, amount_usd: 2, mode: 'ALWAYS', note: 'crm' } }, manager(admin));
    expect(await Query.aiLimitAllowance(null, { scope: 'APP', key: 'crm' }, manager(admin))).toMatchObject({ limit_usd: 2, note: 'crm' });
  });

  it('says when extra dollars are not enough, because tokens ran out', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    await AiLimitRuleModel.create({ scope: 'USER', key: person, limit_tokens: 50 });
    await spend(onMweb(person), 0.1, 100);
    const id = await file(person);
    expect(await Mutation.decideAiLimitRequest(null, { id, input: { approve: true } }, manager(admin))).toMatchObject({ still_stopped: true });
  });

  it('declines with a reason, and gives nothing', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    const id = await file(person);
    expect(await codeOf(Mutation.decideAiLimitRequest(null, { id, input: { approve: false } }, manager(admin)))).toBe('BAD_USER_INPUT');
    const answer = await Mutation.decideAiLimitRequest(null, { id, input: { approve: false, note: 'Use the shared account' } }, manager(admin));
    expect(answer.request).toMatchObject({ status: 'REJECTED', granted_usd: null, grant_mode: null });
    await settled(() => templates().includes('ai-limit-decided'));
    expect(email.mock.calls.map(([m]) => m).find((m) => m.template === 'ai-limit-decided').vars).toMatchObject({ decision: 'Declined', given: '$0.00', valid_for: '-', note: 'Use the shared account' });
    expect(await AiLimitRuleModel.countDocuments()).toBe(0);
  });

  it('is not answered by the person who asked, unless they are a Super Admin', async () => {
    const own = await seedUser('Asha');
    const id = await file(own);
    expect(await codeOf(Mutation.decideAiLimitRequest(null, { id, input: { approve: true } }, manager(own)))).toBe('FORBIDDEN');
    expect(await Mutation.decideAiLimitRequest(null, { id, input: { approve: true } }, superAdmin(own))).toMatchObject({ request: { status: 'APPROVED' } });
    expect(await codeOf(Mutation.decideAiLimitRequest(null, { id: 'nope', input: { approve: true } }, superAdmin(own)))).toBe('NOT_FOUND');
    expect(await codeOf(Mutation.decideAiLimitRequest(null, { id: new Types.ObjectId().toHexString(), input: { approve: true } }, superAdmin(own)))).toBe('NOT_FOUND');
  });

  it('lists requests for the admins, newest first', async () => {
    const admin = await seedUser('Asha');
    const person = await seedUser('Meera');
    const stranger = new Types.ObjectId().toHexString();
    await file(person);
    await file(stranger, { app: '', status: 'REJECTED', decided_at: new Date() });
    const page = await Query.aiLimitRequestsTable(null, { query: { filters: [{ field: 'status', op: 'eq', value: 'PENDING' }] } }, manager(admin));
    expect(page.rows).toMatchObject([{ user_name: 'Meera Rao', user_email: 'meera@duncit.com', decided_at: null }]);
    const all = await Query.aiLimitRequestsTable(null, {}, manager(admin));
    expect(all.total).toBe(2);
    expect(all.rows.find((row) => row.user_id === stranger)).toMatchObject({ user_name: '', app_name: '', decided_at: expect.any(String) });
  });
});

describe('a person’s own page', () => {
  it('shows their figures and nobody else’s', async () => {
    const [mine, other] = [await seedUser('Meera'), await seedUser('Kabir')];
    await spend(onMweb(other), 4);
    await spend(onMweb(mine), 0.5, 40);
    await OpenAiUsageLogModel.create([
      { task: 'ask_duncit.chat', status: 'SUCCESS', user_id: mine, channel: 'MWEB', app: 'mweb', cost_usd: 0.5, total_tokens: 40 },
      { task: 'ask_duncit.chat', status: 'SUCCESS', user_id: other, channel: 'MWEB', app: 'mweb', cost_usd: 4, total_tokens: 400 },
    ]);
    const page = await requestIdentity.run(onMweb(mine), () => Query.myAiUsage(null, { range_days: 7 }, member(mine)));
    expect(page).toMatchObject({ enabled: true, period: 'MONTH', limit_usd: 5, used_usd: 0.5, used_tokens: 40, calls: 1, percent: 10, state: 'OK', can_use: true, stopped_by: null, stopped_name: '', pending_request: null, requests: [], range_days: 7 });
    expect(page.by_feature).toHaveLength(1);
    expect(new Date(page.period_start).getTime()).toBe(periodStart('MONTH').getTime());
  });

  it('says they are stopped by their own limit, and that nothing stops them while limits are off', async () => {
    const mine = await seedUser('Meera');
    await spend(onMweb(mine), 5);
    expect(await Query.myAiUsage(null, {}, member(mine))).toMatchObject({ can_use: false, stopped_by: 'USER', stopped_name: '' });
    await AiLimitSettingsModel.updateOne({}, { $set: { enabled: false } });
    clearAiLimitSettingsCache();
    expect(await Query.myAiUsage(null, {}, member(mine))).toMatchObject({ enabled: false, can_use: true, stopped_by: null });
  });
});

describe('AI switched off for somebody', () => {
  const off = (person: string) => requestIdentity.run(onMweb(person), () => Query.myAiSwitchedOff(null, null, member(person)));

  it('is told apart from a used-up limit, and from limits that are off', async () => {
    const [spent, blocked] = [await seedUser('Meera'), await seedUser('Kabir')];
    await AiLimitRuleModel.create({ scope: 'USER', key: spent, limit_usd: 0.5 });
    await spend(onMweb(spent), 0.5);
    await AiLimitRuleModel.create({ scope: 'USER', key: blocked, blocked: true });
    expect(await off(spent)).toBe(false);
    expect(await off(blocked)).toBe(true);
    const voice = (person: string) => requestIdentity.run(onMweb(person), () => aiLimitRefusal({ task: 'ask_duncit.transcribe', user_id: person }, { switchedOffOnly: true }));
    expect(await voice(spent)).toBeNull();
    expect(await voice(blocked)).toMatchObject({ scope: 'USER', reason: 'BLOCKED' });
    await AiLimitSettingsModel.updateOne({}, { $set: { enabled: false } }, { upsert: true });
    clearAiLimitSettingsCache();
    expect(await off(blocked)).toBe(false);
    expect(await codeOf((async () => Query.myAiSwitchedOff(null, null, { user: null } as never))())).toBe('UNAUTHENTICATED');
  });
});

describe('who may do what', () => {
  it('keeps every admin operation to AI managers and Super Admins', async () => {
    const id = new Types.ObjectId().toHexString();
    const calls = [
      (ctx: ReturnType<typeof makeContext>) => Query.aiLimitsOverview(null, null, ctx),
      (ctx: ReturnType<typeof makeContext>) => Query.aiLimitSettings(null, null, ctx),
      (ctx: ReturnType<typeof makeContext>) => Query.aiLimitPlaces(null, null, ctx),
      (ctx: ReturnType<typeof makeContext>) => Query.aiLimitPeopleTable(null, {}, ctx),
      (ctx: ReturnType<typeof makeContext>) => Query.aiLimitAllowance(null, { scope: 'USER', key: id }, ctx),
      (ctx: ReturnType<typeof makeContext>) => Query.aiLimitFindPeople(null, { search: 'asha' }, ctx),
      (ctx: ReturnType<typeof makeContext>) => Query.aiUsageReport(null, {}, ctx),
      (ctx: ReturnType<typeof makeContext>) => Query.aiSubscriptionReport(null, {}, ctx),
      (ctx: ReturnType<typeof makeContext>) => Query.aiLimitRequestsTable(null, {}, ctx),
      (ctx: ReturnType<typeof makeContext>) => Mutation.updateAiLimitSettings(null, { input: {} as never }, ctx),
      (ctx: ReturnType<typeof makeContext>) => Mutation.setAiLimit(null, { input: { scope: 'USER', key: id } }, ctx),
      (ctx: ReturnType<typeof makeContext>) => Mutation.addAiLimitExtra(null, { scope: 'USER', key: id, amount_usd: 1 }, ctx),
      (ctx: ReturnType<typeof makeContext>) => Mutation.setAiLimitBlocked(null, { scope: 'USER', key: id, blocked: true }, ctx),
      (ctx: ReturnType<typeof makeContext>) => Mutation.resetAiLimit(null, { scope: 'USER', key: id }, ctx),
      (ctx: ReturnType<typeof makeContext>) => Mutation.decideAiLimitRequest(null, { id, input: { approve: true } }, ctx),
    ];
    for (const call of calls) {
      expect(await codeOf((async () => call(makeContext(null)))())).toBe('UNAUTHENTICATED');
      expect(await codeOf((async () => call(makeContext({ id, roles: ['TECH_MANAGER', 'USER'] })))())).toBe('FORBIDDEN');
    }
    expect(await codeOf((async () => Query.myAiUsage(null, {}, makeContext(null)))())).toBe('UNAUTHENTICATED');
    expect(await codeOf((async () => Mutation.requestMoreAiUsage(null, { input: { amount_usd: 1, reason: 'a reason long enough' } }, makeContext(null)))())).toBe('UNAUTHENTICATED');
  });
});
