/**
 * User access, the automatic pause, custom context and Ask Duncit Logs against
 * a real database: an override reaches the very next turn, a pause comes only
 * after enough attempts, everything is on the audit trail, and no setting an
 * operator can save weakens a rule or is stored half-valid.
 */
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { askDuncitTurnLog } from '../../admin/askDuncit.turnLog';
import { askDuncitUsersAdmin } from '../../admin/askDuncit.usersAdmin';
import { AskDuncitAuditModel } from '../../audit/askDuncitAudit.model';
import { recordAudit } from '../../audit/askDuncitAudit.service';
import { askDuncitContextBlocks } from '../../context/askDuncit.contextBlocks';
import { AskDuncitContextBlockModel } from '../../context/askDuncitContextBlock.model';
import { AskDuncitConversationModel } from '../../conversation/askDuncitConversation.model';
import { AskDuncitMessageModel } from '../../conversation/askDuncitMessage.model';
import { DEFAULT_CONTEXT, DEFAULT_GUARD } from '../../settings/askDuncitSettings.defaults';
import { askDuncitSettingsService } from '../../settings/askDuncitSettings.service';
import { AskDuncitUserModel } from '../../users/askDuncitUser.model';
import { activeAccess, userUnavailableReason } from '../../users/askDuncitUser.policy';
import { askDuncitUsers } from '../../users/askDuncitUser.service';

// The first test also builds the indexes of every model it imports.
jest.setTimeout(60_000);

const actor = { user_id: new Types.ObjectId().toString(), role_key: 'OPERATOR' };
const codeOf = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return (e as { extensions?: { code?: string } }).extensions?.code;
  }
  throw new Error('expected a rejection');
};

/** An account with a name — all this module reads of one. */
async function account(first = 'Aarav', last = 'Singh'): Promise<string> {
  const _id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id, profile: { first_name: first, last_name: last, username: `${first}.${last}`.toLowerCase() } } as never);
  return String(_id);
}

const lastAudit = (type: string) => AskDuncitAuditModel.findOne({ type }).sort({ created_at: -1 }).lean();

beforeEach(() => askDuncitSettingsService.clearCache());

describe('one person’s access', () => {
  it('takes effect on the next read, and is on the trail with what it was before', async () => {
    const id = await account();
    await askDuncitUsers.update(id, { access: 'BLOCKED', note: 'spam' }, actor);
    expect(userUnavailableReason(activeAccess(await askDuncitUsers.get(id)))).toBe('USER_BLOCKED');
    const row = await lastAudit('ACCESS_CHANGED');
    expect(JSON.parse(row?.detail ?? '{}')).toMatchObject({ scope: 'USER', target: id, before: { access: 'ROLE' }, after: { access: 'BLOCKED' } });
    expect(row?.reason).toBe('spam');
  });

  it('changes only what was sent', async () => {
    const id = await account();
    await askDuncitUsers.update(id, { messages_per_day: 5, blocked_tools: ['find_pods'] }, actor);
    const row = await askDuncitUsers.update(id, { instructions: 'Speak Hindi.' }, actor);
    expect(row).toMatchObject({ messages_per_day: 5, blocked_tools: ['find_pods'], instructions: 'Speak Hindi.', user_name: 'Aarav Singh', customized: true });
  });

  it('refuses a tool both allowed and blocked, a limit out of range, an end in the past, an unknown field and a person who is not there', async () => {
    const id = await account();
    const refusals = [
      { allowed_tools: ['find_pods'], blocked_tools: ['find_pods'] },
      { messages_per_day: 0 },
      { tokens_per_day: 10 },
      { expires_at: '2020-01-01T00:00:00Z' },
      { expires_at: 'tomorrow' },
      { model: 'some-model' },
      { disabled_features: ['everything'] },
      { allowed_tools: ['DROP TABLE'] },
      { kill_switch: true },
    ];
    for (const input of refusals) expect(await codeOf(askDuncitUsers.update(id, input as never, actor))).toBe('BAD_USER_INPUT');
    expect(await askDuncitUsers.get(id)).toBeNull();
    expect(await codeOf(askDuncitUsers.update(new Types.ObjectId().toString(), { access: 'BLOCKED' }, actor))).toBe('NOT_FOUND');
    expect(await codeOf(askDuncitUsers.update('nobody', { access: 'BLOCKED' }, actor))).toBe('NOT_FOUND');
  });

  it('goes back to the role on reset, lifting a pause and keeping their use', async () => {
    const id = await account();
    await askDuncitUsers.noteUse(id, 'Aarav', 'MEMBER');
    await askDuncitUsers.update(id, { access: 'READ_ONLY', messages_per_day: 5 }, actor);
    await AskDuncitUserModel.updateOne({ user_id: id }, { $set: { suspended_until: new Date(Date.now() + 1e6) } });
    const row = await askDuncitUsers.reset(id, actor);
    expect(row).toMatchObject({ access: 'ROLE', messages_per_day: null, suspended_until: null, customized: false, messages: 1 });
    expect(await codeOf(askDuncitUsers.reset(new Types.ObjectId().toString(), actor))).toBe('NOT_FOUND');
  });

  it('keeps an end in the future, and takes it off again', async () => {
    const id = await account();
    const ends = new Date(Date.now() + 3_600_000);
    expect((await askDuncitUsers.update(id, { access: 'READ_ONLY', expires_at: ends.toISOString() }, actor)).expires_at).toEqual(ends);
    expect((await askDuncitUsers.update(id, { expires_at: null }, actor)).expires_at).toBeNull();
  });

  it('never stops an answer over a count that could not be written', async () => {
    const failing = jest.spyOn(AskDuncitUserModel, 'updateOne').mockRejectedValueOnce(new Error('db down'));
    await expect(askDuncitUsers.noteUse('u1', 'Aarav', 'MEMBER')).resolves.toBeUndefined();
    failing.mockRestore();
    expect(await askDuncitUsers.get('u1')).toBeNull();
  });

  it('counts use once per message', async () => {
    const id = await account();
    await Promise.all([askDuncitUsers.noteUse(id, 'Aarav', 'MEMBER'), askDuncitUsers.noteUse(id, 'Aarav', 'HOST')]);
    expect(await askDuncitUsers.get(id)).toMatchObject({ messages: 2, customized: false, access: 'ROLE' });
  });
});

describe('the automatic pause', () => {
  const attack = (user_id: string) => recordAudit({ type: 'VIOLATION', violation_kind: 'PROMPT_INJECTION', status: 'BLOCKED', actor: { user_id } });
  const guard = { ...DEFAULT_GUARD, suspend_after: 3, suspend_window_minutes: 30, suspend_hours: 2 };

  it('comes with the attempt that reaches the limit, for as long as set', async () => {
    const id = await account();
    for (let i = 0; i < 2; i += 1) {
      await attack(id);
      expect(await askDuncitUsers.noteAttack({ user_id: id }, guard, 'PROMPT_INJECTION')).toBeNull();
    }
    await attack(id);
    const until = await askDuncitUsers.noteAttack({ user_id: id }, guard, 'PROMPT_INJECTION');
    expect((until?.getTime() ?? 0) - Date.now()).toBeGreaterThan(7_100_000);
    const row = await askDuncitUsers.get(id);
    expect(row?.violations).toBe(3);
    expect(userUnavailableReason(activeAccess(row))).toBe('USER_SUSPENDED');
    expect(await lastAudit('ACCESS_CHANGED')).toMatchObject({ severity: 'CRITICAL', reason: 'Paused after 3 blocked attempts' });
  });

  it('counts only this person’s blocked attempts inside the window, and nothing when switched off', async () => {
    const [id, other] = [await account(), await account('Riya')];
    for (let i = 0; i < 5; i += 1) await attack(other);
    await recordAudit({ type: 'VIOLATION', violation_kind: 'PRIVILEGE_ESCALATION', status: 'OK', actor: { user_id: id } });
    await recordAudit({ type: 'VIOLATION', violation_kind: 'RATE_LIMIT', status: 'BLOCKED', actor: { user_id: id } });
    expect(await askDuncitUsers.noteAttack({ user_id: id }, guard, 'PROMPT_INJECTION')).toBeNull();
    expect(await askDuncitUsers.noteAttack({ user_id: other }, { ...guard, auto_suspend: false }, 'PROMPT_INJECTION')).toBeNull();
    expect(await askDuncitUsers.noteAttack({ user_id: null }, guard, 'PROMPT_INJECTION')).toBeNull();
  });
});

describe('the people table', () => {
  it('starts from who already talked to the assistant, once', async () => {
    const id = await account();
    await AskDuncitConversationModel.create({ user_id: id, role_key: 'MEMBER', message_count: 6, violation_count: 1, last_message_at: new Date() });
    const first = await askDuncitUsersAdmin.table(null);
    expect(first.rows).toEqual([expect.objectContaining({ user_id: id, user_name: 'Aarav Singh', messages: 3, violations: 1, state: 'ROLE' })]);
    await AskDuncitConversationModel.create({ user_id: await account('Riya'), role_key: 'MEMBER', message_count: 2 });
    expect((await askDuncitUsersAdmin.table(null)).total).toBe(1);
  });

  it('filters by access and finds an account by part of its name, never by its contact details', async () => {
    const [a, b] = [await account('Aarav', 'Singh'), await account('Riya', 'Verma')];
    await askDuncitUsers.update(a, { access: 'BLOCKED' }, actor);
    await askDuncitUsers.update(b, { messages_per_day: 9 }, actor);
    const blocked = await askDuncitUsersAdmin.table({ filters: [{ field: 'access', op: 'eq', value: 'BLOCKED' }] } as never);
    expect(blocked.rows.map((row) => row.user_id)).toEqual([a]);
    expect(await askDuncitUsersAdmin.people('riya ver')).toEqual([{ id: b, name: 'Riya Verma', username: 'riya.verma' }]);
    expect(await askDuncitUsersAdmin.people('aarav.s')).toEqual([expect.objectContaining({ id: a })]);
    expect(await askDuncitUsersAdmin.people(a)).toEqual([expect.objectContaining({ id: a })]);
    expect(await askDuncitUsersAdmin.people('.')).toEqual([]);
    expect(await askDuncitUsersAdmin.people('.*')).toEqual([]);
  });
});

describe('the guard and context settings', () => {
  it('start from the defaults and change only what is sent', async () => {
    expect(await askDuncitSettingsService.get()).toMatchObject({ guard: DEFAULT_GUARD, context: DEFAULT_CONTEXT });
    const value = await askDuncitSettingsService.update({ guard: { strictness: 'STRICT', blocked_phrases: ['free tickets'] }, context: { likely_tool_count: 3 } }, actor);
    expect(value.guard).toEqual({ ...DEFAULT_GUARD, strictness: 'STRICT', blocked_phrases: ['free tickets'] });
    expect(value.context).toEqual({ ...DEFAULT_CONTEXT, likely_tool_count: 3 });
    askDuncitSettingsService.clearCache();
    expect((await askDuncitSettingsService.get()).guard.strictness).toBe('STRICT');
  });

  it('refuse a phrase that would match everything, a number out of range and a field that is not there', async () => {
    const bad = [
      { guard: { blocked_phrases: ['a'] } },
      { guard: { suspend_after: 1 } },
      { guard: { strictness: 'OFF' } },
      { guard: { rules: [] } },
      { context: { max_context_chars: 10 } },
      { context: { likely_tool_count: 99 } },
      { context: { guardrails: false } },
    ];
    for (const input of bad) expect(await codeOf(askDuncitSettingsService.update(input as never, actor))).toBe('BAD_USER_INPUT');
    expect((await askDuncitSettingsService.get()).guard).toEqual(DEFAULT_GUARD);
  });

  it('give a role stored before the app-only rule its seeded value', async () => {
    const value = await askDuncitSettingsService.updateRole('MEMBER', { messages_per_day: 7 }, actor);
    expect(value.roles.find((role) => role.role_key === 'MEMBER')).toMatchObject({ app_tools_only: true, messages_per_day: 7 });
    expect(value.roles.find((role) => role.role_key === 'STAFF')?.app_tools_only).toBe(false);
  });
});

describe('custom context', () => {
  const input = { title: 'Diwali fest', body: 'There is a Diwali fest this weekend.', priority: 5 };

  it('is written, changed and removed with the text on the trail', async () => {
    const block = await askDuncitContextBlocks.create(input, actor);
    const id = String(block._id);
    const changed = await askDuncitContextBlocks.update(id, { body: 'The fest is over now, sadly.', enabled: false }, actor);
    expect(changed).toMatchObject({ title: 'Diwali fest', enabled: false, priority: 5 });
    expect((await lastAudit('CONTEXT_CHANGED'))?.detail).toContain('There is a Diwali fest');
    expect(await askDuncitContextBlocks.remove(id, actor)).toBe(true);
    expect(await AskDuncitContextBlockModel.countDocuments()).toBe(0);
  });

  it('reaches only the people it is for, most important first', async () => {
    await askDuncitContextBlocks.create({ ...input, title: 'Everyone' }, actor);
    await askDuncitContextBlocks.create({ ...input, title: 'Hosts', audience_roles: ['HOST'], priority: 50 }, actor);
    await askDuncitContextBlocks.create({ ...input, title: 'Off', enabled: false }, actor);
    const titles = async (role: 'HOST' | 'MEMBER') => (await askDuncitContextBlocks.forTurn({ role, userId: 'u', surface: 'MWEB', entityType: '' })).map((b) => b.title);
    expect(await titles('HOST')).toEqual(['Hosts', 'Everyone']);
    expect(await titles('MEMBER')).toEqual(['Everyone']);
  });

  it('refuses text too short, dates the wrong way round and a block that is not there', async () => {
    expect(await codeOf(askDuncitContextBlocks.create({ ...input, body: 'short' }, actor))).toBe('BAD_USER_INPUT');
    expect(await codeOf(askDuncitContextBlocks.create({ title: 'No text' }, actor))).toBe('BAD_USER_INPUT');
    expect(await codeOf(askDuncitContextBlocks.create({ ...input, starts_at: '2026-12-02T00:00:00Z', ends_at: '2026-12-01T00:00:00Z' }, actor))).toBe('BAD_USER_INPUT');
    expect(await codeOf(askDuncitContextBlocks.create({ ...input, user_ids: ['me'] }, actor))).toBe('BAD_USER_INPUT');
    const block = await askDuncitContextBlocks.create({ ...input, ends_at: '2026-12-31T00:00:00Z' }, actor);
    expect(await codeOf(askDuncitContextBlocks.update(String(block._id), { starts_at: '2027-01-01T00:00:00Z' }, actor))).toBe('BAD_USER_INPUT');
    const missing = new Types.ObjectId().toString();
    expect(await codeOf(askDuncitContextBlocks.update(missing, { enabled: true }, actor))).toBe('NOT_FOUND');
    expect(await codeOf(askDuncitContextBlocks.remove(missing, actor))).toBe('NOT_FOUND');
    expect(await codeOf(askDuncitContextBlocks.remove('x', actor))).toBe('NOT_FOUND');
  });

  it('counts an answer it was part of without looking edited', async () => {
    const block = await askDuncitContextBlocks.create(input, actor);
    await askDuncitContextBlocks.noteUsed([block._id]);
    await askDuncitContextBlocks.noteUsed([]);
    const after = await askDuncitContextBlocks.get(String(block._id));
    expect(after?.used).toBe(1);
    expect(after?.updated_at).toEqual(block.updated_at);
    expect(await askDuncitContextBlocks.get('x')).toBeNull();
  });
});

describe('Ask Duncit Logs', () => {
  async function turn(user_id: string, over: Record<string, unknown> = {}, question = 'my number is 9876543210') {
    const conversation_id = new Types.ObjectId();
    const message = await AskDuncitMessageModel.create({ conversation_id, user_id, role: 'assistant', status: 'COMPLETE', content: 'Mail a@b.co', model: 'm', prompt_tokens: 10, completion_tokens: 5, ...over });
    await recordAudit({ type: 'QUERY', actor: { user_id, user_name: 'Aarav', role_key: 'MEMBER', surface: 'NATIVE' }, message_id: String(message._id), query: question });
    return String(message._id);
  }

  it('pairs each answer with its question, masked, newest first', async () => {
    const id = await turn('u1', { tool_calls: [{ name: 'find_pods', title: 'Find pods', status: 'OK' }] });
    const { rows, total } = await askDuncitTurnLog.table(null, {});
    expect(total).toBe(1);
    expect(rows[0]).toMatchObject({ id, question: 'my number is [phone]', answer: 'Mail [email]', user_name: 'Aarav', surface: 'NATIVE', outcome: 'ANSWERED', tools: ['Find pods: OK'], tokens: 15 });
  });

  it('narrows to one outcome or one person on the database', async () => {
    await turn('u1', { low_confidence: true });
    await turn('u2', { error_code: 'INJECTION_BLOCKED' });
    await turn('u2', { status: 'FAILED', error_code: 'NETWORK' });
    const outcomes = async (filter: Parameters<typeof askDuncitTurnLog.table>[1]) => (await askDuncitTurnLog.table(null, filter)).rows.map((row) => row.outcome);
    expect(await outcomes({ outcome: 'LOW_CONFIDENCE' })).toEqual(['LOW_CONFIDENCE']);
    expect(await outcomes({ outcome: 'BLOCKED' })).toEqual(['BLOCKED']);
    expect((await outcomes({ user_id: 'u2' })).sort()).toEqual(['BLOCKED', 'FAILED']);
    expect(await outcomes({ outcome: 'ANSWERED' })).toEqual([]);
  });

  it('opens one with everything behind the answer', async () => {
    const trace = { context: [{ key: 'guardrails', chars: 9 }], searches: [{ query: 'call 9876543210', found: ['finance_my_wallet'] }], tools_available: 200, rounds: 2 };
    const id = await turn('u1', { trace, knowledge_refs: [{ id: 'k', title: 'Refunds' }], eval_reason: 'Grounded' });
    expect(await askDuncitTurnLog.detail(id)).toMatchObject({
      turn: { id },
      answer: 'Mail [email]',
      knowledge: ['Refunds'],
      trace_context: trace.context,
      trace_searches: [{ query: 'call [phone]', found: ['finance_my_wallet'] }],
      tools_available: 200,
      rounds: 2,
      events: [expect.objectContaining({ type: 'QUERY' })],
    });
  });

  it('shows a tool with no title by its name, and what a person said of the answer', async () => {
    const id = await turn('u1', {
      tool_calls: [{ name: 'find_pods', title: '', status: 'ERROR', risk: 'READ', duration_ms: 3, error_code: 'ERROR' }],
      attachments: [{ url: 'https://ik.test/a.png', kind: 'IMAGE', name: 'a.png', mime: 'image/png', size: 1 }],
      feedback: { rating: 'DOWN', comment: 'call 9876543210' },
      confidence: 0.4,
    });
    expect((await askDuncitTurnLog.table(null, {})).rows[0]).toMatchObject({ tools: ['find_pods: ERROR'], confidence: 0.4, feedback_rating: 'DOWN' });
    expect(await askDuncitTurnLog.detail(id)).toMatchObject({ attachments: 1, feedback_comment: 'call [phone]', tool_calls: [{ title: 'find_pods', error_code: 'ERROR' }] });
  });

  it('opens an answer stored before today’s fields, with no question on record', async () => {
    const _id = new Types.ObjectId();
    const old = { _id, conversation_id: new Types.ObjectId(), user_id: 'u9', role: 'assistant', status: 'COMPLETE', content: 'Hello', model: 'm', prompt_tokens: 1, completion_tokens: 1, cost_usd: 0, created_at: new Date() };
    await AskDuncitMessageModel.collection.insertOne(old as never);
    expect((await askDuncitTurnLog.table(null, { user_id: 'u9' })).rows[0]).toMatchObject({ question: '', user_name: '', role_key: '', surface: '', page_route: '', tools: [], confidence: null, feedback_rating: null });
    expect(await askDuncitTurnLog.detail(String(_id))).toMatchObject({ knowledge: [], attachments: 0, tool_calls: [], trace_context: [], tools_available: 0, actions: [], events: [] });
  });

  it('opens an answer from before the trace was kept, and nothing that is not an answer', async () => {
    const id = await turn('u1');
    expect(await askDuncitTurnLog.detail(id)).toMatchObject({ trace_context: [], trace_searches: [], rounds: 0 });
    expect(await askDuncitTurnLog.detail('x')).toBeNull();
    expect(await askDuncitTurnLog.detail(new Types.ObjectId().toString())).toBeNull();
  });
});
