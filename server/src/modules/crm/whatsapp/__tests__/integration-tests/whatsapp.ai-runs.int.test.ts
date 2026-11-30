import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { openaiChat } from '@services/openai/openai.client';
import { WaGroupModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaAiJobModel, WaGatewayLogModel } from '../../whatsapp.model.ops';
import { waAi } from '../../whatsapp.ai';

jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));

/** What an AI run does when it is stopped, answered oddly or cut off. */
const ask = openaiChat as jest.Mock;
const ok = (body: unknown) => ({ ok: true, content: JSON.stringify(body), model: 'm' });
const answer = (body: unknown) => ask.mockResolvedValueOnce(ok(body));
const prompt = (call = 0): string => ask.mock.calls[call][0].messages[0].content;
const userId = new Types.ObjectId().toString();
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
const KEY = { connection_key: 'default' };
let seq = 0;

const lead = (extra: Record<string, unknown> = {}) => {
  seq += 1;
  return WaUserLeadModel.create({ ...KEY, phone: `9194${String(10_000_000 + seq)}`, ...extra });
};
const group = (jid: string, name: string) => WaGroupModel.create({ ...KEY, group_jid: jid, name });

async function ended() {
  for (let i = 0; i < 100 && !(await waAi.job())?.finished_at; i += 1) await new Promise((r) => setTimeout(r, 20));
  return waAi.job();
}

beforeEach(() => ask.mockReset());
afterEach(() => jest.restoreAllMocks());

describe('a tagging run', () => {
  it('stops between batches when a person cancels it, and keeps what was read', async () => {
    await WaGroupModel.insertMany(Array.from({ length: 41 }, (_, i) => ({ ...KEY, group_jid: `g${i}@g.us`, name: `Group ${i}` })));
    ask.mockImplementationOnce(async () => {
      await waAi.cancelTagging();
      return ok({ groups: [{ id: 'g1', city: 'Lucknow', tags: [] }] });
    });

    await waAi.startTagging('GROUPS', null, userId);

    expect(await ended()).toMatchObject({ status: 'CANCELLED', total: 41, processed: 0, error: null });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(await WaGroupModel.countDocuments({ ai_city: 'Lucknow' })).toBe(1);
    expect(await WaGatewayLogModel.countDocuments()).toBe(0);
  });

  it('gives a lead only what its groups say, and leaves it alone when they say nothing', async () => {
    await group('g1@g.us', 'Family');
    await group('g2@g.us', 'Lucknow');
    const quiet = await lead({ source_groups: [{ jid: 'g1@g.us', name: 'Family' }] });
    const placed = await lead({ source_groups: [{ jid: 'g2@g.us', name: 'Lucknow' }] });
    answer({ groups: [{ id: 'g2', city: 'Lucknow', tags: [] }] });

    await waAi.startTagging('GROUPS', null, userId);

    expect(await ended()).toMatchObject({ status: 'DONE', total: 2, tagged: 1 });
    expect(await WaUserLeadModel.findById(quiet._id).lean()).toMatchObject({ city: '', ai_tags: [], ai_tagged_at: null });
    const after = await WaUserLeadModel.findById(placed._id).lean();
    expect(after).toMatchObject({ city: 'Lucknow', ai_tags: [] });
    expect(after?.ai_tagged_at).toBeInstanceOf(Date);
  });

  it('tags nothing when the answer names only rows nobody asked about', async () => {
    await group('g1@g.us', 'Runners');
    answer({ groups: [{ id: 'ghost', city: 'Pune', tags: ['x'] }] });
    await waAi.startTagging('GROUPS', null, userId);
    expect(await ended()).toMatchObject({ status: 'DONE', tagged: 0 });
    expect(await WaGroupModel.findOne().lean()).toMatchObject({ ai_city: '', ai_tagged_at: null });

    await WaAiJobModel.deleteMany({});
    const row = await lead({ name: 'Asha' });
    answer({ leads: [{ id: 'ghost', city: 'Pune', tags: [] }] });
    await waAi.startTagging('LEADS', { ids: [String(row._id)] }, userId);
    expect(await ended()).toMatchObject({ status: 'DONE', tagged: 0 });
    expect(await WaUserLeadModel.findById(row._id).lean()).toMatchObject({ city: '', ai_tagged_at: null });
  });

  it('needs a selection to tag leads, and refuses an answer with no content', async () => {
    await expect(waAi.startTagging('LEADS', null, userId)).rejects.toMatchObject(badInput);
    expect(await WaAiJobModel.countDocuments()).toBe(0);
    ask.mockResolvedValueOnce({ ok: true, content: '', model: 'm' });
    await expect(waAi.filter('people in Lucknow')).rejects.toThrow();
  });

  it('logs a run that could not even save its own failure', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const down = new Error('db down');
    jest.spyOn(WaAiJobModel, 'updateOne').mockImplementation(() => {
      throw down;
    });

    await waAi.startTagging('GROUPS', null, userId);
    for (let i = 0; i < 100 && error.mock.calls.length === 0; i += 1) await new Promise((r) => setTimeout(r, 20));

    expect(error).toHaveBeenCalledWith('crm.whatsapp', 'aiTagging', { error: down });
  });
});

describe('rows an older release stored', () => {
  it('reads a group that has only its id, and a lead with no groups, tags or name', async () => {
    await WaGroupModel.collection.insertOne({ ...KEY, group_jid: 'old@g.us' } as never);
    answer({ groups: [{ id: 'g1', city: 'Lucknow', tags: ['old'] }] });
    await waAi.startTagging('GROUPS', null, userId);
    expect(await ended()).toMatchObject({ status: 'DONE', total: 1, tagged: 1 });
    expect(prompt()).toContain('{"id":"g1","name":"","community":"","description":""}');
    expect(await WaGroupModel.findOne().lean()).toMatchObject({ ai_city: 'Lucknow', ai_tags: ['old'] });

    await WaAiJobModel.deleteMany({});
    const { insertedId } = await WaUserLeadModel.collection.insertOne({ ...KEY, phone: '919811110000' } as never);
    answer({ leads: [{ id: 'l1', city: 'Pune', tags: ['new'] }] });
    await waAi.startTagging('LEADS', { ids: [String(insertedId)] }, userId);
    expect(await ended()).toMatchObject({ status: 'DONE', tagged: 1 });
    expect(prompt(1)).toContain('"groups":[]');
    expect(await WaUserLeadModel.findById(insertedId).lean()).toMatchObject({ city: 'Pune', ai_tags: ['new'] });
  });

  it('tells the assistant about a lead that has nothing but a number', async () => {
    const { insertedId } = await WaUserLeadModel.collection.insertOne({ ...KEY, phone: '919811110001' } as never);
    answer({ summary: 's', intent: 'i', next_step: 'n', suggested_reply: 'r' });
    expect(await waAi.insight(String(insertedId))).toMatchObject({ summary: 's' });
    expect(prompt()).toContain('"tags":[],"groups":[]');
  });
});

describe('what the assistant is told about a lead', () => {
  it('says there are no messages yet, and names the person by their own WhatsApp name', async () => {
    const row = await lead({ push_name: 'ravi k', tags: ['vip'], ai_tags: ['running'], source_groups: [{ jid: 'g', name: 'Runners' }] });
    answer({ summary: 's', intent: 'i', next_step: 'n', suggested_reply: 'r' });

    await waAi.insight(String(row._id));

    expect(prompt()).toContain('No messages yet.');
    expect(prompt()).toContain('ravi k');
    expect(prompt()).toContain('"groups":["Runners"]');
    expect(prompt()).toContain('["vip","running"]');
  });
});
