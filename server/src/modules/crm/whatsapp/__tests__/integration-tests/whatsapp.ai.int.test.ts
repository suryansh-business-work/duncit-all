import { Types } from 'mongoose';
import { openaiChat } from '@services/openai/openai.client';
import { WaGroupModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaAiJobModel, WaGatewayLogModel, WaLeadMessageModel } from '../../whatsapp.model.ops';
import { waAi } from '../../whatsapp.ai';
import { classifyGatewayError, errorText, waLogs } from '../../whatsapp.logs';

jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));

/** AI tagging, filters from words, drafts and log advice; and the gateway log itself. */
const ask = openaiChat as jest.Mock;
const answer = (body: unknown) => ask.mockResolvedValueOnce({ ok: true, content: JSON.stringify(body), model: 'm' });
const prompt = (call = 0): string => ask.mock.calls[call][0].messages[0].content;
const userId = new Types.ObjectId().toString();
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
const KEY = { connection_key: 'default' };

beforeEach(() => ask.mockReset());

async function finished() {
  for (let i = 0; i < 100 && (await waAi.job())?.status === 'RUNNING'; i += 1) await new Promise((r) => setTimeout(r, 20));
  return waAi.job();
}
const lead = (extra: Record<string, unknown> = {}) => WaUserLeadModel.create({ ...KEY, phone: `9195${Math.floor(10_000_000 + Math.random() * 80_000_000)}`, ...extra });

describe('group tagging', () => {
  it('reads group names once and lets members inherit, never over what a person set', async () => {
    await WaGroupModel.create({ ...KEY, group_jid: 'g1@g.us', name: 'Runners | Gomti Nagar | Lucknow' });
    const groups = [{ jid: 'g1@g.us', name: 'Runners' }];
    const blank = await lead({ source_groups: groups });
    const set = await lead({ source_groups: groups, city: 'Delhi', user_type: 'Host' });
    answer({ groups: [{ id: 'g1', city: 'Lucknow', area: 'Gomti Nagar', state: 'Uttar Pradesh', topic: 'Running', user_type: 'Athlete', tags: ['fitness', 'morning'] }, { id: 'ghost', city: 'X', tags: [] }] });

    expect(await waAi.startTagging('GROUPS', null, userId)).toMatchObject({ mode: 'GROUPS', status: 'RUNNING' });
    expect(await finished()).toMatchObject({ status: 'DONE', total: 1, tagged: 1 });

    expect(prompt()).toContain('Runners | Gomti Nagar | Lucknow');
    expect(await WaGroupModel.findOne().lean()).toMatchObject({ ai_city: 'Lucknow', ai_topic: 'Running', ai_tags: ['fitness', 'morning'] });
    expect(await WaUserLeadModel.findById(blank._id).lean()).toMatchObject({ city: 'Lucknow', area: 'Gomti Nagar', user_type: 'Athlete', ai_tags: ['fitness', 'morning', 'Running'] });
    expect(await WaUserLeadModel.findById(set._id).lean()).toMatchObject({ city: 'Delhi', user_type: 'Host', area: 'Gomti Nagar' });
  });

  it('reports why a run failed and logs it', async () => {
    await WaGroupModel.create({ ...KEY, group_jid: 'g1@g.us', name: 'A' });
    ask.mockResolvedValueOnce({ ok: false, code: 'DISABLED', message: 'This AI feature is switched off', status: 0, model: 'm' });
    await waAi.startTagging('GROUPS', null, userId);
    expect(await finished()).toMatchObject({ status: 'FAILED', error: expect.stringContaining('switched off') });
    expect(await WaGatewayLogModel.findOne().lean()).toMatchObject({ code: 'AI_TAGGING_FAILED', level: 'WARNING' });
  });

  it('keeps one run at a time, can be cancelled, and frees a run whose server died', async () => {
    const running = await WaAiJobModel.create({ ...KEY, mode: 'GROUPS' });
    expect((await waAi.startTagging('GROUPS', null, userId)).id).toBe(String(running._id));
    expect(await waAi.cancelTagging()).toMatchObject({ status: 'CANCELLED' });

    const dead = await WaAiJobModel.create({ ...KEY, mode: 'GROUPS' });
    await WaAiJobModel.collection.updateOne({ _id: dead._id }, { $set: { updated_at: new Date(Date.now() - 60 * 60 * 1000) } });
    expect((await waAi.startTagging('GROUPS', null, userId)).id).not.toBe(String(dead._id));
    await finished();
  });
});

describe('lead tagging', () => {
  it('tags the selected leads from their own messages and skips the rest', async () => {
    const a = await lead({ name: 'Asha', source_groups: [{ jid: 'g', name: 'Book club' }] });
    const b = await lead({ name: 'Bob' });
    await WaLeadMessageModel.create({ phone: a.phone, chat_jid: 'x', direction: 'IN', status: 'RECEIVED', text: 'Kal run hai kya', sent_at: new Date() });
    answer({ leads: [{ id: 'l1', city: 'Lucknow', user_type: 'Athlete', language: 'Hinglish', tags: ['running'], summary: 'Asks about runs.', confidence: 0.8 }] });

    await waAi.startTagging('LEADS', { ids: [String(a._id)] }, userId);
    expect(await finished()).toMatchObject({ status: 'DONE', total: 1, tagged: 1 });

    expect(prompt()).toContain('Kal run hai kya');
    expect(prompt()).not.toContain('Bob');
    expect(await WaUserLeadModel.findById(a._id).lean()).toMatchObject({ language: 'Hinglish', ai_tags: ['running'], ai_summary: 'Asks about runs.', ai_confidence: 0.8 });
    expect((await WaUserLeadModel.findById(b._id).lean())?.ai_tagged_at).toBeNull();
  });

  it('survives an answer with odd values and refuses a bad mode or an empty selection', async () => {
    const a = await lead();
    answer({ leads: [{ id: 'l1', city: 42, user_type: null, language: '', tags: 'x', summary: 7, confidence: 'high' }] });
    await waAi.startTagging('LEADS', { ids: [String(a._id)] }, userId);
    expect(await finished()).toMatchObject({ status: 'DONE', tagged: 1 });
    expect(await WaUserLeadModel.findById(a._id).lean()).toMatchObject({ city: '', ai_confidence: 0 });

    await expect(waAi.startTagging('EVERYTHING', null, userId)).rejects.toMatchObject(badInput);
    await expect(waAi.startTagging('LEADS', { ids: [] }, userId)).rejects.toMatchObject(badInput);
  });
});

describe('filters and lists from words', () => {
  it('turns a sentence into a filter that runs, with how many match', async () => {
    await lead({ city: 'Lucknow', has_replied: true });
    await lead({ city: 'Lucknow' });
    answer({ filter: { match: 'ALL', rules: [{ field: 'city', op: 'in', values: ['Lucknow'] }, { field: 'has_replied', op: 'is_true' }] }, explanation: 'Lucknow people who replied' });

    const result = await waAi.filter('Lucknow ke log jinhone reply kiya');

    expect(result).toMatchObject({ matches: 1, explanation: 'Lucknow people who replied' });
    expect(prompt()).toContain('Lucknow (2)');
    expect(prompt()).toContain('do_not_campaign: boolean');
  });

  it('refuses an empty sentence and a filter that could not run', async () => {
    await expect(waAi.filter('  ')).rejects.toMatchObject(badInput);
    answer({ filter: { match: 'ALL', rules: [{ field: 'salary', op: 'gte', value: 10 }] }, explanation: '' });
    await expect(waAi.filter('rich people')).rejects.toMatchObject(badInput);
    answer({ nope: true });
    await expect(waAi.filter('x')).rejects.toThrow();
    ask.mockResolvedValueOnce({ ok: true, content: 'not json', model: 'm' });
    await expect(waAi.filter('x')).rejects.toThrow();
  });

  it('suggests only lists that run and hold someone', async () => {
    await lead({ city: 'Lucknow' });
    const rules = (field: string, value: string) => ({ match: 'ALL', rules: [{ field, op: 'in', values: [value] }] });
    answer({ lists: [{ name: 'Lucknow', filter: rules('city', 'Lucknow') }, { name: 'Empty', filter: rules('city', 'Pune') }, { name: 'Broken', filter: rules('salary', '1') }] });
    expect(await waAi.suggestLists()).toEqual([expect.objectContaining({ name: 'Lucknow', leads_count: 1 })]);
  });
});

describe('drafts and insight', () => {
  it('drafts for a list with placeholders and for one lead with their details', async () => {
    answer({ text: 'Hi {{name|there}}' });
    expect(await waAi.writeMessage({ goal: 'Invite to the run' })).toEqual({ text: 'Hi {{name|there}}' });
    expect(prompt()).toContain('{{name|there}}');
    expect(prompt()).toContain('A list of leads');

    const a = await lead({ name: 'Asha', city: 'Lucknow' });
    answer({ text: 'Hi Asha' });
    await waAi.writeMessage({ goal: 'Invite', lead_id: String(a._id), tone: 'warm', language: 'Hindi' });
    expect(prompt(1)).toContain('Asha');
    expect(prompt(1)).toContain('Hindi');

    await expect(waAi.writeMessage({ goal: ' ' })).rejects.toMatchObject(badInput);
    await expect(waAi.writeMessage({ goal: 'x', lead_id: new Types.ObjectId().toString() })).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('reads a lead’s messages oldest first', async () => {
    const a = await lead({ name: 'Asha' });
    const base = { phone: a.phone, chat_jid: 'x', status: 'RECEIVED' };
    await WaLeadMessageModel.create([
      { ...base, direction: 'IN', text: 'first', sent_at: new Date('2026-11-01T10:00:00Z') },
      { ...base, direction: 'OUT', text: 'second', sent_at: new Date('2026-11-01T11:00:00Z') },
      { ...base, direction: 'IN', text: '', kind: 'IMAGE', group_name: 'Runners', sent_at: new Date('2026-11-01T12:00:00Z') },
    ]);
    answer({ summary: 's', intent: 'i', next_step: 'n', suggested_reply: 'r' });

    expect(await waAi.insight(String(a._id))).toEqual({ summary: 's', intent: 'i', next_step: 'n', suggested_reply: 'r' });
    expect(prompt().indexOf('first')).toBeLessThan(prompt().indexOf('second'));
    expect(prompt()).toContain('IN [Runners]');
  });
});

describe('gateway log', () => {
  const entry = { level: 'ERROR' as const, source: 'session' as const, code: 'SESSION_LOST', message: 'Lost' };

  it('keeps one open row per problem, counts repeats, and opens a new row after it is resolved', async () => {
    await waLogs.add(entry);
    await waLogs.add({ ...entry, detail: 'again' });
    expect(await WaGatewayLogModel.find().lean()).toEqual([expect.objectContaining({ count: 2, detail: 'again' })]);
    expect(await waLogs.summary()).toMatchObject({ open_errors: 1, open_warnings: 0, last_error_at: expect.any(String) });

    const [open] = (await waLogs.list({})).items;
    expect(await waLogs.resolve([open.id], 'Restarted', { id: userId, name: 'Agent' })).toBe(1);
    expect(await waLogs.resolve([open.id], '', { id: userId, name: 'Agent' })).toBe(0);
    expect(await waLogs.resolve([], '', { id: userId, name: 'Agent' })).toBe(0);
    await waLogs.add(entry);
    expect((await waLogs.list({ filters: [{ field: 'is_open', op: 'is_true' }] })).total).toBe(1);
    expect((await waLogs.list({ filters: [{ field: 'is_open', op: 'is_false' }] })).items[0]).toMatchObject({ resolved_by_name: 'Agent', resolved_note: 'Restarted' });
    expect((await waLogs.list({ search: 'lost', filters: [{ field: 'level', op: 'in', values: ['WARNING'] }] })).total).toBe(0);
  });

  it('explains a log and keeps the advice', async () => {
    await waLogs.add(entry);
    const [row] = (await waLogs.list({})).items;
    answer({ advice: '1. Restart the connection.' });
    expect(await waAi.explainLog(row.id)).toMatchObject({ ai_advice: '1. Restart the connection.' });
    await expect(waAi.explainLog(new Types.ObjectId().toString())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    await expect(waLogs.saveAdvice(new Types.ObjectId().toString(), 'x')).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('reads what a gateway error means', () => {
    const code = (text: string) => classifyGatewayError(new Error(text)).code;
    expect(code('OpenWA POST x failed (429): SEND_PACING_LIMITED')).toBe('RATE_LIMITED');
    expect(code('OpenWA GET x failed (403): forbidden')).toBe('KEY_REFUSED');
    expect(code('Account restricted: tos_block')).toBe('ACCOUNT_RESTRICTED');
    expect(code('Recipient is not registered')).toBe('NUMBER_UNREACHABLE');
    expect(code('OpenWA POST x failed (409): engine')).toBe('SESSION_NOT_READY');
    expect(code('OpenWA GET x failed (503): page')).toBe('GATEWAY_TIMEOUT');
    expect(code('The WhatsApp gateway could not be reached')).toBe('GATEWAY_UNREACHABLE');
    expect(code('boom')).toBe('GATEWAY_ERROR');
    expect([errorText('x'), errorText(null), errorText(undefined)]).toEqual(['x', '', '']);
    // Anything else thrown still says what it holds.
    expect(errorText({ status: 502 })).toBe('{ status: 502 }');
  });

  it('never throws when a log cannot be written', async () => {
    const spy = jest.spyOn(WaGatewayLogModel, 'updateOne').mockRejectedValueOnce(new Error('db down'));
    await expect(waLogs.add(entry)).resolves.toBeUndefined();
    spy.mockRestore();
  });
});
