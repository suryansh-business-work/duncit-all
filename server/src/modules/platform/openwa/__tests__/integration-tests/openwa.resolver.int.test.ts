import type { AuthUser, GraphQLContext } from '@context';
import { ASSIGNABLE_ROLES, updateOpenWaSettings } from '../../openwa.settings';
import { OpenWaAuditModel } from '../../openwa.model';
import { openwaResolvers } from '../../openwa.resolver';
import { linkOpenWaAccount, startFakeOpenWa, stopFakeOpenWa, type FakeOpenWa } from '../fakeOpenWa';

/** Every OpenWA field checks the person's seat on the server first, whichever console or AI client asked. */
const { Query, Mutation } = openwaResolvers;
const person = (roles: string[], over: Partial<AuthUser> = {}): AuthUser => ({ id: `u-${roles.join('-')}`, email: `${roles[0]?.toLowerCase()}@duncit.com`, roles, ...over });
const SUPER = person(['SUPER_ADMIN']);
const TECH = person(['TECH_MANAGER']);
const CRM = person(['CRM_MANAGER']);
const ctx = (user: AuthUser | null, app = 'tech') => ({ user, client: { app } }) as unknown as GraphQLContext;
const saved = process.env.OPENWA_WEBHOOK_URL;
let fake: FakeOpenWa;

async function codeOf(work: () => unknown): Promise<string> {
  try {
    await work();
    return 'ALLOWED';
  } catch (error) {
    return (error as { extensions?: { code?: string } }).extensions?.code ?? 'ERROR';
  }
}

const read = (user: AuthUser | null, capability = 'SessionController_findAll', extra: Record<string, unknown> = {}, app?: string) =>
  Query.openwaRead(null, { capability, ...extra }, ctx(user, app));
const write = (user: AuthUser | null, capability: string, input: unknown, reason?: string | null) =>
  Mutation.openwaWrite(null, { capability, input_json: JSON.stringify(input), reason }, ctx(user));

beforeEach(async () => {
  fake = startFakeOpenWa();
  delete process.env.OPENWA_WEBHOOK_URL;
  await linkOpenWaAccount();
});
afterEach(() => {
  stopFakeOpenWa();
  if (saved === undefined) delete process.env.OPENWA_WEBHOOK_URL;
  else process.env.OPENWA_WEBHOOK_URL = saved;
});

describe('deny by default', () => {
  it('refuses someone signed out, and a seat the settings do not name, on every reading field', async () => {
    expect(await codeOf(() => read(null))).toBe('UNAUTHENTICATED');
    const fields = [
      () => read(CRM),
      () => Query.openwaChatHistory(null, { input: { chat_id: '919811112222' } }, ctx(CRM)),
      () => Query.openwaGroupChatHistory(null, { input: { chat_id: '120363@g.us' } }, ctx(CRM)),
      () => Query.openwaAccounts(null, {}, ctx(CRM)),
      () => Query.openwaCoverage(null, {}, ctx(CRM)),
      () => Query.openwaEvents(null, {}, ctx(CRM)),
    ];
    for (const field of fields) expect(await codeOf(field)).toBe('FORBIDDEN');
    expect(fake.calls).toEqual([]);
    expect(await OpenWaAuditModel.countDocuments()).toBe(0);
  });
});

describe('who may read and write', () => {
  it('lets a Tech Manager read and write by default, and a Super Admin do everything', async () => {
    expect((await read(TECH)).status).toBe('OK');
    expect((await write(TECH, 'MessageController_react', { chatId: '919811112222', messageId: 'm1', emoji: 'x' }, 'Reacting for the user')).status).toBe('OK');
    expect((await write(SUPER, 'ContactController_blockContact', { contactId: '919811112222' }, 'Spam')).status).toBe('OK');
  });

  it('lets a seat added to the read list read, but not write', async () => {
    await updateOpenWaSettings({ read_roles: ['TECH_MANAGER', 'CRM_MANAGER'] }, { id: SUPER.id, superAdmin: true });
    expect((await read(CRM)).status).toBe('OK');
    expect(await Query.openwaAccounts(null, {}, ctx(CRM))).toEqual([expect.objectContaining({ id: 'default' })]);
    expect(await codeOf(() => write(CRM, 'MessageController_react', { chatId: '919811112222', messageId: 'm1', emoji: 'x' }, 'Reacting'))).toBe('FORBIDDEN');
  });

  it('checks the level of the capability itself: a removal needs the destructive seat', async () => {
    await updateOpenWaSettings({ write_roles: ['TECH_MANAGER', 'CRM_MANAGER'], destructive_roles: ['TECH_MANAGER'] }, { id: SUPER.id, superAdmin: true });
    expect((await write(CRM, 'MessageController_react', { chatId: '919811112222', messageId: 'm1', emoji: 'x' }, 'Reacting')).status).toBe('OK');
    expect(await codeOf(() => write(CRM, 'ContactController_blockContact', { contactId: '919811112222' }, 'Spam'))).toBe('FORBIDDEN');
  });

  it('runs an unknown capability at the level of the field asked, and answers it as unknown', async () => {
    expect((await read(TECH, 'curl_anything')).error).toMatchObject({ code: 'UNKNOWN_CAPABILITY' });
    expect((await write(TECH, 'curl_anything', {}, 'Trying')).error).toMatchObject({ code: 'UNKNOWN_CAPABILITY' });
    expect(await codeOf(() => write(CRM, 'curl_anything', {}, 'Trying'))).toBe('FORBIDDEN');
  });

  it('needs a reason for every write, kept in the audit log; a read needs none', async () => {
    const react = { chatId: '919811112222', messageId: 'm1', emoji: 'x' };
    expect(await codeOf(() => write(TECH, 'MessageController_react', react, null))).toBe('BAD_USER_INPUT');
    expect(await codeOf(() => write(TECH, 'MessageController_react', react, '   '))).toBe('BAD_USER_INPUT');
    await write(TECH, 'MessageController_react', react, '  Reacting for the user ');
    await read(TECH);
    const rows = await OpenWaAuditModel.find().sort({ at: 1, _id: 1 }).lean();
    expect(rows.map((row) => row.reason)).toEqual(['Reacting for the user', '']);
  });
});

describe('what a run answers', () => {
  it('gives the gateway’s answer as JSON text, and none when there is none', async () => {
    fake.on('GET', '/sessions', { json: { items: [{ id: 's1' }], total: 1 } });
    const evidence = await read(TECH, 'SessionController_findAll', { input_json: '{"limit":1}' });
    expect(JSON.parse(evidence.data_json ?? '')).toEqual({ items: [{ id: 's1' }], total: 1 });
    expect((await read(TECH, 'curl_anything')).data_json).toBeNull();
  });

  it('refuses arguments that are not a JSON object', async () => {
    expect(await codeOf(() => read(TECH, 'SessionController_findAll', { input_json: '[1]' }))).toBe('BAD_USER_INPUT');
  });

  it('tags a run an AI client asked for as MCP, and one without an email by the person’s id', async () => {
    await read(person(['TECH_MANAGER'], { id: 'no-mail', email: null }), 'SessionController_findAll', {}, 'mcp-tools');
    expect(await OpenWaAuditModel.findOne().lean()).toMatchObject({ via: 'MCP', user_name: 'no-mail', user_id: 'no-mail' });
  });
});

describe('chat history fields', () => {
  it('reads a chat and audits the read under the history tool', async () => {
    fake.on('GET', '/sessions/s1/messages/919811112222@c.us/history', { json: [{ id: 'm1', body: 'Hi', timestamp: 1_790_000_000 }] });
    const answer = await Query.openwaChatHistory(null, { input: { chat_id: '919811112222', mode: 'LIVE' } }, ctx(TECH));
    expect(answer.messages.map((m) => m.id)).toEqual(['m1']);
    expect(answer.evidence.data_json).toBeNull();
    const audit = answer.evidence.evidence_ids.find((id) => id.startsWith('audit:'))?.slice('audit:'.length);
    expect(await OpenWaAuditModel.findById(audit).lean()).toMatchObject({
      op: 'MessageController_getChatHistory',
      tool: 'openwa_chat_history',
      access: 'READ',
      account_id: 'default',
      chat_id: '919811112222@c.us',
      outcome: 'OK',
      verification: 'VERIFIED',
      input_summary: '{"chat_id":"919811112222","mode":"LIVE"}',
      is_send: false,
    });
  });

  it('audits a group read under the group tool, and a refused one as failed with its code', async () => {
    const answer = await Query.openwaGroupChatHistory(null, { input: { chat_id: '919811112222' } }, ctx(TECH));
    expect(answer.evidence.error?.code).toBe('INVALID_INPUT');
    expect(await OpenWaAuditModel.findOne().lean()).toMatchObject({ tool: 'openwa_group_chat_history', outcome: 'FAILED', code: 'INVALID_INPUT', account_id: null, http_status: null });
  });
});

describe('fields only Tech may use', () => {
  it('refuses them to anyone but Tech, even a seat that may read', async () => {
    await updateOpenWaSettings({ read_roles: ['CRM_MANAGER'] }, { id: SUPER.id, superAdmin: true });
    const fields = [
      () => Query.openwaDiagnostics(null, {}, ctx(CRM)),
      () => Query.openwaAnalytics(null, {}, ctx(CRM)),
      () => Query.openwaAuditLog(null, {}, ctx(CRM)),
      () => Query.openwaSettings(null, {}, ctx(CRM)),
      () => Mutation.updateOpenwaSettings(null, { input: { writes_per_minute: 5 } }, ctx(CRM)),
      () => Mutation.openwaEnsureWebhooks(null, {}, ctx(CRM)),
      () => Mutation.runOpenwaLiveChecks(null, {}, ctx(CRM)),
    ];
    for (const field of fields) expect(await codeOf(field)).toBe('FORBIDDEN');
  });

  it('answers them to a Tech Manager', async () => {
    expect((await Query.openwaDiagnostics(null, {}, ctx(TECH))).checks.length).toBeGreaterThan(0);
    expect((await Query.openwaAnalytics(null, { days: 7 }, ctx(TECH))).days).toBe(7);
    expect(await Query.openwaAuditLog(null, { filter: null, page: 1, page_size: 10 }, ctx(TECH))).toMatchObject({ page: 1, page_size: 10 });
    expect(await Query.openwaSettings(null, {}, ctx(TECH))).toMatchObject({ assignable_roles: [...ASSIGNABLE_ROLES], webhook_url_set: false });
    expect(await Mutation.openwaEnsureWebhooks(null, {}, ctx(TECH))).toEqual([expect.objectContaining({ account_id: 'default', status: 'NOT_CONFIGURED' })]);
    expect((await Mutation.runOpenwaLiveChecks(null, {}, ctx(TECH))).length).toBeGreaterThan(0);
    expect((await Mutation.runOpenwaLiveChecks(null, { account_id: 'default' }, ctx(TECH))).length).toBeGreaterThan(0);
  });

  it('lets a Tech Manager change the limits but not who may use OpenWA; a Super Admin may', async () => {
    expect(await Mutation.updateOpenwaSettings(null, { input: { writes_per_minute: 5 } }, ctx(TECH))).toMatchObject({ writes_per_minute: 5, updated_by: TECH.id });
    expect(await codeOf(() => Mutation.updateOpenwaSettings(null, { input: { read_roles: ['CRM_MANAGER'] } }, ctx(TECH)))).toBe('FORBIDDEN');
    process.env.OPENWA_WEBHOOK_URL = 'http://server:4000/openwa/webhook';
    expect(await Mutation.updateOpenwaSettings(null, { input: { read_roles: ['CRM_MANAGER'] } }, ctx(SUPER))).toMatchObject({ read_roles: ['CRM_MANAGER'], webhook_url_set: true });
  });
});

describe('listing fields', () => {
  it('pages events and filters coverage for a reader', async () => {
    expect(await Query.openwaEvents(null, { filter: { event: 'message.*' }, page: 1, page_size: 5 }, ctx(TECH))).toMatchObject({ total: 0, page_size: 5 });
    expect(await Query.openwaEvents(null, {}, ctx(TECH))).toMatchObject({ page: 1, page_size: 50 });
    const view = await Query.openwaCoverage(null, { filter: { status: 'EXCLUDED' } }, ctx(TECH));
    expect(view.rows.every((row) => row.status === 'EXCLUDED')).toBe(true);
    expect((await Query.openwaCoverage(null, { filter: null }, ctx(TECH))).returned).toBe(view.total);
  });
});
