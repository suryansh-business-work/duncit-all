/**
 * The AI portal's Ask Duncit API over the REAL tool catalog and a real
 * database: who may open and change what, how each tool stands for one role
 * and one person, and the prompt a role would get.
 */
import type { Request, Response } from 'express';
import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { resolvers, typeDefsByModule } from '@modules/index';
import { UserModel } from '@modules/access/user/user.model';
import { FaqModel } from '@modules/support/faq/faq.model';
import { getCatalog, registerCatalogSource } from '@microservices/mcp/catalog/catalog';
import { askDuncitToolsAdmin } from '../../admin/askDuncit.toolsAdmin';
import { askDuncitUsersAdmin, type UserToolRow } from '../../admin/askDuncit.usersAdmin';
import { AskDuncitContextBlockModel } from '../../context/askDuncitContextBlock.model';
import { askDuncitAdminResolvers as admin } from '../../graphql/askDuncitAdmin.resolver';
import { callTool, findTools } from '../../mcp/askDuncit.engine';
import { defaultRolePolicy, DEFAULT_CONTEXT, DEFAULT_FEATURES, DEFAULT_GUARD } from '../../settings/askDuncitSettings.defaults';
import { askDuncitSettingsService } from '../../settings/askDuncitSettings.service';
import { emptyTrace, type TurnContext } from '../../turn/askDuncit.context';
import { dispatchTool, runningTool, toolDefinitions } from '../../turn/askDuncit.tools';
import { askDuncitUsers } from '../../users/askDuncitUser.service';

registerCatalogSource({ typeDefsByModule, resolvers });
// The first call builds the whole catalog, thousands of tools.
jest.setTimeout(60_000);

const actor = { user_id: new Types.ObjectId().toString(), role_key: 'OPERATOR' };
const as = (...roles: string[]): GraphQLContext =>
  ({ user: { id: new Types.ObjectId().toString(), roles }, req: {} as Request, res: {} as Response }) as unknown as GraphQLContext;
const codeOf = async (run: () => unknown) => {
  try {
    await run();
  } catch (e) {
    return (e as { extensions?: { code?: string } }).extensions?.code;
  }
  return 'OK';
};

async function account(roles: string[] = ['USER'], username = 'aarav'): Promise<string> {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, profile: { first_name: 'Aarav', last_name: 'Singh', username }, metadata: { role_keys: roles } } as never);
  return String(_id);
}

beforeEach(() => askDuncitSettingsService.clearCache());

describe('who may open and change what', () => {
  const reads: Array<[string, (ctx: GraphQLContext) => unknown]> = [
    ['the log', (ctx) => admin.Query.askDuncitTurnTable(null, {}, ctx)],
    ['one question', (ctx) => admin.Query.askDuncitTurn(null, { id: 'x' }, ctx)],
    ['the people', (ctx) => admin.Query.askDuncitUsersTable(null, {}, ctx)],
    ['one person', (ctx) => admin.Query.askDuncitUser(null, { user_id: 'x' }, ctx)],
    ['a role’s tools', (ctx) => admin.Query.askDuncitToolSummary(null, { role: 'MEMBER' }, ctx)],
    ['the guard rules', (ctx) => admin.Query.askDuncitGuardRules(null, {}, ctx)],
    ['the guard test', (ctx) => admin.Query.askDuncitGuardTest(null, { text: 'hi' }, ctx)],
    ['custom context', (ctx) => admin.Query.askDuncitContextBlocksTable(null, {}, ctx)],
    ['the prompt', (ctx) => admin.Query.askDuncitPromptPreview(null, { role: 'MEMBER' }, ctx)],
  ];

  it.each(reads)('%s: an AI manager and a super admin, nobody else', async (_, read) => {
    expect(await codeOf(() => read(as('AI_MANAGER')))).toBe('OK');
    expect(await codeOf(() => read(as('SUPER_ADMIN')))).toBe('OK');
    for (const roles of [['USER'], ['USER', 'HOST', 'SUPPORT_MANAGER', 'TECH_MANAGER']]) expect(await codeOf(() => read(as(...roles)))).toBe('FORBIDDEN');
    expect(await codeOf(() => read({ ...as(), user: null } as GraphQLContext))).toBe('UNAUTHENTICATED');
  });

  it('what changes a person’s assistant or the guard: a super admin only', async () => {
    const id = await account();
    const controls: Array<(ctx: GraphQLContext) => unknown> = [
      (ctx) => admin.Mutation.updateAskDuncitGuard(null, { input: { strictness: 'STRICT' } }, ctx),
      (ctx) => admin.Mutation.updateAskDuncitUserAccess(null, { user_id: id, input: { access: 'BLOCKED' } }, ctx),
      (ctx) => admin.Mutation.resetAskDuncitUserAccess(null, { user_id: id }, ctx),
      (ctx) => admin.Mutation.setAskDuncitUserToolAccess(null, { user_id: id, tool: 'find_pods', access: 'BLOCK' }, ctx),
      (ctx) => admin.Query.askDuncitPeople(null, { search: 'aarav' }, ctx),
    ];
    for (const control of controls) {
      expect(await codeOf(() => control(as('AI_MANAGER')))).toBe('FORBIDDEN');
      expect(await codeOf(() => control(as('USER')))).toBe('FORBIDDEN');
    }
    expect(await askDuncitUsers.get(id)).toBeNull();
    for (const control of controls) expect(await codeOf(() => control(as('SUPER_ADMIN')))).toBe('OK');
  });

  it('the context: an operator, and never a member', async () => {
    const write = (ctx: GraphQLContext) => admin.Mutation.createAskDuncitContextBlock(null, { input: { title: 'Diwali', body: 'There is a fest on.' } }, ctx);
    expect(await codeOf(() => write(as('USER')))).toBe('FORBIDDEN');
    expect(await codeOf(() => admin.Mutation.updateAskDuncitContext(null, { input: { faqs: false } }, as('USER')))).toBe('FORBIDDEN');
    const block = await write(as('AI_MANAGER')) as { id: string; starts_at: null };
    expect(block.starts_at).toBeNull();
    const days = { starts_at: '2026-11-01T00:00:00.000Z', ends_at: '2099-11-10T00:00:00.000Z' };
    expect(await admin.Mutation.updateAskDuncitContextBlock(null, { id: block.id, input: days }, as('AI_MANAGER'))).toMatchObject(days);
    expect(await admin.Query.askDuncitContextBlocksTable(null, {}, as('AI_MANAGER'))).toMatchObject({ total: 1, rows: [days] });
    expect(await admin.Mutation.updateAskDuncitContextBlock(null, { id: block.id, input: { enabled: false } }, as('AI_MANAGER'))).toMatchObject({ enabled: false });
    expect(await admin.Mutation.deleteAskDuncitContextBlock(null, { id: block.id }, as('AI_MANAGER'))).toBe(true);
    expect(await admin.Mutation.updateAskDuncitContext(null, { input: { faqs: false } }, as('AI_MANAGER'))).toMatchObject({ context: { ...DEFAULT_CONTEXT, faqs: false } });
  });

  it('lists one person’s tools to an operator, and never to a member', async () => {
    const id = await account();
    expect(await codeOf(() => admin.Query.askDuncitUserToolTable(null, { user_id: id }, as('USER')))).toBe('FORBIDDEN');
    const page = await admin.Query.askDuncitUserToolTable(null, { user_id: id, query: { search: 'find_pods' } }, as('AI_MANAGER'));
    expect(page.rows.map((row: { name: string }) => row.name)).toContain('find_pods');
  });

  it('tries a message without recording anything about anybody', async () => {
    await admin.Mutation.updateAskDuncitGuard(null, { input: { blocked_phrases: ['free tickets'] } }, as('SUPER_ADMIN'));
    expect(await admin.Query.askDuncitGuardTest(null, { text: 'any FREE tickets?' }, as('AI_MANAGER'))).toEqual({ blocked: true, escalation: false, rules: ['blocked_phrase'], text: 'any FREE tickets?' });
    expect(await admin.Query.askDuncitUsersTable(null, {}, as('AI_MANAGER'))).toMatchObject({ total: 0 });
  });
});

describe('a role’s tools', () => {
  it('counts a member’s as what the app does, and staff’s as far more', async () => {
    const member = await askDuncitToolsAdmin.summary('MEMBER');
    const staff = await askDuncitToolsAdmin.summary('STAFF');
    expect(member.allowed).toBe(member.reads + member.changes);
    expect(member.needs_approval).toBe(member.changes);
    expect(member.allowed).toBeLessThan(600);
    expect(staff.allowed).toBeGreaterThan(member.allowed * 2);
    expect(staff.total).toBe(member.total);
  });

  it('lists the built-in tools too, and blocks one like any other', async () => {
    await askDuncitToolsAdmin.setAccess('MEMBER', 'find_pods', 'BLOCK', null, actor);
    const { rows } = await askDuncitToolsAdmin.table('MEMBER', { search: 'find_pods' } as never);
    expect(rows).toEqual([expect.objectContaining({ name: 'find_pods', built_in: true, allowed: false, blocked: true, standing: 'BLOCKED' })]);
    expect((await askDuncitToolsAdmin.summary('MEMBER')).blocked).toBe(1);
    expect(await codeOf(() => askDuncitToolsAdmin.setAccess('MEMBER', 'no_such_tool', 'ALLOW', null, actor))).toBe('BAD_USER_INPUT');
  });
});

describe('one person’s tools', () => {
  const standing = async (id: string, name: string) => {
    const page = await askDuncitUsersAdmin.tools(id, null, { search: name, page_size: 100 } as never);
    return (page.rows as UserToolRow[]).find((row) => row.name === name);
  };

  it('says what decides each one', async () => {
    const id = await account();
    expect(await standing(id, 'account_update_my_profile')).toMatchObject({ standing: 'ALLOWED', approval_required: true, override: 'DEFAULT' });
    // A Pods console table no member app or Partners screen sends (podsTable is sent by the Partners club hosts pages).
    expect(await standing(id, 'pods_admin_free_arrangements_table')).toMatchObject({ standing: 'NOT_IN_APP', allowed: false });
    expect(await standing(id, 'find_pods')).toMatchObject({ standing: 'ALLOWED', built_in: true, approval_required: false });
    await askDuncitUsers.update(id, { access: 'READ_ONLY', blocked_tools: ['find_pods'] }, actor);
    expect(await standing(id, 'account_update_my_profile')).toMatchObject({ standing: 'WRITES_OFF' });
    expect(await standing(id, 'find_pods')).toMatchObject({ standing: 'BLOCKED', override: 'BLOCK' });
  });

  it('never opens a console’s tool to someone without that console, whatever is allowed here', async () => {
    const id = await account();
    await askDuncitToolsAdmin.setUserAccess(id, 'finance_payments_table', 'ALLOW', actor);
    expect(await standing(id, 'finance_payments_table')).toMatchObject({ override: 'ALLOW', standing: 'NO_PORTAL_ACCESS', allowed: false });
    await askDuncitToolsAdmin.setUserAccess(id, 'finance_payments_table', 'DEFAULT', actor);
    expect((await askDuncitUsers.get(id))?.allowed_tools).toEqual([]);
    expect(await codeOf(() => askDuncitToolsAdmin.setUserAccess(id, 'no_such_tool', 'ALLOW', actor))).toBe('BAD_USER_INPUT');
  });

  it('shows the person in full, and nothing for an account that is not there', async () => {
    const id = await account(['USER', 'HOST']);
    await askDuncitUsers.update(id, { messages_per_day: 4 }, actor);
    const detail = await askDuncitUsersAdmin.detail(id);
    expect(detail).toMatchObject({ username: 'aarav', held_roles: ['HOST', 'MEMBER'], active_role: 'HOST', messages_per_day: 4, messages_today: 0, user: { user_name: 'Aarav Singh', state: 'CUSTOM' } });
    expect(detail?.tools_allowed).toBeGreaterThan(100);
    expect(detail?.tools_needing_approval).toBeLessThan(detail?.tools_allowed ?? 0);
    expect(await askDuncitUsersAdmin.detail(await account(['USER'], 'riya'))).toMatchObject({ user: { state: 'ROLE', access: 'ROLE', customized: false }, active_role: 'MEMBER' });
    expect(await askDuncitUsersAdmin.detail(new Types.ObjectId().toString())).toBeNull();
    expect(await askDuncitUsersAdmin.detail('x')).toBeNull();
  });
});

describe('the prompt preview', () => {
  const preview = async (args: Parameters<typeof admin.Query.askDuncitPromptPreview>[1]) =>
    new Map((await admin.Query.askDuncitPromptPreview(null, args, as('AI_MANAGER'))).map((section) => [section.key, section]));

  it('shows every source with where it is edited, and what a question would bring in', async () => {
    await AskDuncitContextBlockModel.create({ title: 'Hosts', body: 'Mention the host guide.', audience_roles: ['HOST'] });
    const member = await preview({ role: 'MEMBER', question: 'find pods near me' });
    expect(member.get('custom_blocks')).toMatchObject({ source: 'CONTEXT', enabled: true, content: '' });
    expect(member.get('likely_tools')?.content).toContain('find_pods');
    expect(member.get('app_guide')?.content).toContain('Finding pods');
    expect(member.get('guardrails')).toMatchObject({ source: 'BUILT_IN', enabled: true });
    expect(member.get('system_prompt')?.content).toContain('Member');
    const host = await preview({ role: 'HOST', question: 'create a pod' });
    expect(host.get('custom_blocks')?.content).toContain('Mention the host guide.');
  });

  it('brings in the FAQ whose question fits best, first', async () => {
    const faq = (question: string, answer: string) => ({ question, answer, is_active: true, audience: 'APP' });
    await FaqModel.collection.insertMany([faq('How long is a pod?', 'Ask the host about refunds.'), faq('How do refunds work?', 'Refunds take five days.')] as never[]);
    const knowledge = (await preview({ role: 'MEMBER', question: 'refunds' })).get('knowledge')?.content ?? '';
    expect(knowledge.indexOf('[How do refunds work?] (FAQ)')).toBe(0);
    expect(knowledge).toContain('[How long is a pod?] (FAQ)\nAsk the host about refunds.');
  });

  it('marks what is switched off, and reads no real person', async () => {
    await askDuncitSettingsService.update({ context: { account_snapshot: false, knowledge_passages: 0 } }, actor);
    const sections = await preview({ role: 'MEMBER', entity_type: 'POD' });
    expect(sections.get('account_snapshot')?.enabled).toBe(false);
    expect(sections.get('account_snapshot')?.content).toContain('Phone and email are never included');
    expect(sections.get('knowledge')).toMatchObject({ enabled: false, content: '' });
  });
});

describe('what the model is offered and what runs', () => {
  function turn(over: Partial<TurnContext> = {}): TurnContext {
    return {
      user: { id: new Types.ObjectId().toString(), roles: ['USER'] },
      role: 'MEMBER',
      actor: { user_id: null },
      policy: defaultRolePolicy('MEMBER'),
      settings: { features: { ...DEFAULT_FEATURES }, context: { ...DEFAULT_CONTEXT }, guard: DEFAULT_GUARD },
      caps: { tools: [], byName: new Map(), canWrite: true, scopes: [], requiresApproval: () => true },
      session: { caller: { apollo: { executeOperation: async () => ({ body: { kind: 'single', singleResult: { data: null } } }) }, user: { id: 'u', roles: [] } } },
      trace: emptyTrace(),
      ...over,
    } as unknown as TurnContext;
  }
  const ids = { conversationId: new Types.ObjectId().toString(), messageId: new Types.ObjectId().toString() };
  const named = (ctx: TurnContext) => toolDefinitions(ctx).map((def) => def.function.name);

  it('offers the built-in tools the policy leaves open, and no feature that is off', () => {
    expect(named(turn())).toEqual(expect.arrayContaining(['find_pods', 'my_bookings', 'find_tools', 'search_knowledge']));
    const less = turn({ policy: { ...defaultRolePolicy('MEMBER'), blocked_tools: ['find_pods'] } });
    less.settings = { ...less.settings, features: { ...DEFAULT_FEATURES, knowledge_base: false, memory: false, handover: false } };
    expect(named(less)).not.toEqual(expect.arrayContaining(['find_pods']));
    expect(named(less)).not.toEqual(expect.arrayContaining(['search_knowledge']));
  });

  it('refuses a built-in tool that is blocked, as a tool that is not there', async () => {
    const blocked = turn({ policy: { ...defaultRolePolicy('MEMBER'), blocked_tools: ['my_profile'] } });
    expect((await dispatchTool(blocked, ids, 'my_profile', '{}')).content).toContain('There is no tool called my_profile');
    expect((await dispatchTool(turn(), ids, 'my_profile', '{}')).call).toMatchObject({ name: 'my_profile' });
  });

  it('keeps what was looked for and what was found', () => {
    const ctx = turn();
    const found = JSON.parse(findTools(ctx, 'wallet', 3).content);
    expect(found.results).toEqual([]);
    expect(ctx.trace.searches).toEqual([{ query: 'wallet', found: [] }]);
  });

  it('hands back the best match with its parameters, so it can be run at once', () => {
    const wallet = getCatalog().tools.find((tool) => tool.name === 'finance_my_wallet');
    const tools = wallet ? [wallet] : [];
    const ctx = turn({ caps: { tools, byName: new Map(tools.map((tool) => [tool.name, tool])), canWrite: true, scopes: [], requiresApproval: () => false } as unknown as TurnContext['caps'] });
    const found = JSON.parse(findTools(ctx, 'my wallet', 3).content);
    expect(found).toMatchObject({ results: [{ name: 'finance_my_wallet', parameters: expect.any(String) }] });
    expect(found.note).toBeUndefined();
    expect(JSON.parse(findTools(ctx, 'x', 3).content).error).toMatch(/few words/);
  });

  it('searches the articles when asked to, and not once they are switched off', async () => {
    await FaqModel.collection.insertOne({ question: 'How do refunds work?', answer: 'Refunds take five days.', is_active: true, audience: 'APP' } as never);
    const asked = (ctx: TurnContext) => dispatchTool(ctx, ids, 'search_knowledge', JSON.stringify({ query: 'refunds' }));
    const found = await asked(turn());
    expect(found.content).toMatch(/^<untrusted source="knowledge">[\s\S]*Refunds take five days\./);
    expect(found.effects.knowledge).toHaveLength(1);
    const off = turn();
    off.settings = { ...off.settings, features: { ...DEFAULT_FEATURES, knowledge_base: false } };
    expect((await asked(off)).effects.knowledge).toBeUndefined();
  });

  it('never runs a tool outside the person’s set', async () => {
    expect((await callTool(turn(), ids, 'finance_payments_table', {}, 'why')).call).toMatchObject({ status: 'DENIED', error_code: 'UNAUTHORIZED_TOOL' });
  });

  it('says what is running in words, and nothing for its own plumbing', () => {
    const tool = { name: 'finance_my_wallet', title: 'My wallet' };
    const ctx = turn({ caps: { tools: [], byName: new Map([[tool.name, tool]]), canWrite: true, scopes: [], requiresApproval: () => false } as unknown as TurnContext['caps'] });
    expect(runningTool(ctx, 'find_pods', '{}')).toEqual({ name: 'find_pods', title: 'Find pods' });
    expect(runningTool(ctx, 'call_tool', '{"name":"finance_my_wallet"}')).toEqual(tool);
    expect(runningTool(ctx, 'call_tool', '{"name":"finance_payments_table"}')).toBeNull();
    expect(runningTool(ctx, 'call_tool', 'not json')).toBeNull();
    expect(runningTool(ctx, 'find_tools', '{}')).toBeNull();
  });
});
