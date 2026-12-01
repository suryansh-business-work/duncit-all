/**
 * How the person in a chat feels, read by the AI against a real database: what
 * is kept of its answer, the scores before, a chat that moved on while it was
 * read, and an AI that is off. The AI is faked at the chat client; the prompts
 * are the AI Library's own.
 */
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { openaiChat } from '@services/openai/openai.client';
import { SocialDmAutomationModel, resetDmAutomationCache } from '../../social.automation.settings';
import { socialChatResolvers } from '../../social.chat.resolver';
import { readPendingSentiment } from '../../social.chat.sentiment';
import { SocialConversationModel, SocialMessageModel } from '../../social.conversation.model';
import { conversationThread } from '../../social.conversations';

const chatMock = openaiChat as jest.Mock;
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });
const answer = (results: unknown) => chatMock.mockResolvedValueOnce({ ok: true, content: JSON.stringify({ results }), model: 'gpt', usage: null });
const aiIsOff = () => chatMock.mockResolvedValueOnce({ ok: false, code: 'DISABLED', status: 0, message: 'This AI feature is switched off.', model: 'gpt' });
const promptOf = (call: number): string => chatMock.mock.calls[call][0].messages[1].content;
const MINUTE = 60_000;
const ago = (ms: number) => new Date(Date.now() - ms);

const chat = (over: Record<string, unknown> = {}) =>
  SocialConversationModel.create({
    account_id: new Types.ObjectId().toHexString(),
    platform: 'INSTAGRAM',
    participant: { external_id: new Types.ObjectId().toHexString(), username: 'asha.k' },
    last_inbound_at: ago(MINUTE),
    last_message_at: ago(MINUTE),
    ...over,
  });
const say = (conversationId: unknown, text: string) =>
  SocialMessageModel.create({ conversation_id: String(conversationId), account_id: 'a', direction: 'IN', text, sent_at: new Date(), status: 'RECEIVED' });
const feelingOf = async (id: unknown) => (await SocialConversationModel.findById(id).lean())?.sentiment;
const read = (over: Record<string, unknown> = {}) => ({ score: 70, mood: 'POSITIVE', trend: 'UP', urgency: 'LOW', emotions: ['HAPPY'], reason: 'Thanked us.', advice: ['Invite them'], ...over });
const kept = (over: Record<string, unknown> = {}) => ({ ...read(), read_at: ago(5 * MINUTE), history: [{ score: 70, at: ago(5 * MINUTE) }], ...over });

/** The first use of a collection builds its indexes, which a slow machine takes its time over. */
beforeAll(() => Promise.all([SocialConversationModel.init(), SocialMessageModel.init()]), 60_000);

beforeEach(() => {
  resetDmAutomationCache();
  chatMock.mockReset();
});

describe('readPendingSentiment', () => {
  it('keeps what the AI read, tidied, and shows it on the chat', async () => {
    const happy = await chat();
    const upset = await chat({ last_message_at: ago(2 * MINUTE) });
    await say(happy._id, 'Loved it, thank you!');
    answer([
      { id: String(happy._id), ...read({ score: 91.6, emotions: ['HAPPY', 'SMUG', 'GRATEFUL', 'CALM'], reason: `  ${'r'.repeat(250)}`, advice: ['a'.repeat(250), ' ', 7, 'b', 'c', 'd'] }) },
      { id: String(upset._id), score: -20, mood: 'NEGATIVE', trend: 'SIDEWAYS', urgency: 'SOON', emotions: 'angry', reason: 5, advice: null },
    ]);
    await expect(readPendingSentiment()).resolves.toBe(2);

    expect(chatMock.mock.calls[0][0]).toMatchObject({ task: 'marketing.chat_sentiment', json: true, detail: '2 chats' });
    expect(promptOf(0)).toContain(JSON.stringify({ id: String(happy._id), network: 'INSTAGRAM', chat: 'Person: Loved it, thank you!' }));
    expect(await feelingOf(happy._id)).toMatchObject({
      score: 92,
      mood: 'POSITIVE',
      trend: 'UP',
      urgency: 'LOW',
      emotions: ['HAPPY', 'GRATEFUL'],
      reason: 'r'.repeat(200),
      advice: ['a'.repeat(200), 'b', 'c'],
      read_at: expect.any(Date),
      history: [{ score: 92, at: expect.any(Date) }],
    });
    expect(await feelingOf(upset._id)).toMatchObject({ score: 0, mood: 'NEGATIVE', trend: 'STEADY', urgency: 'LOW', emotions: [], reason: '', advice: [] });
    const { conversation } = await conversationThread(String(happy._id));
    expect(conversation.sentiment).toMatchObject({ score: 92, mood: 'POSITIVE', emotions: ['HAPPY', 'GRATEFUL'], read_at: expect.any(String), history: [{ score: 92, at: expect.any(String) }] });
    expect((await conversationThread(String((await chat())._id))).conversation.sentiment).toBeNull();
  });

  it.each<[string, Record<string, unknown>]>([
    ['a mood it does not know', { mood: 'GRUMPY' }],
    ['no mood', { mood: undefined }],
    ['no score', { score: null }],
    ['a score that is no number', { score: 'high' }],
  ])('keeps nothing of an answer with %s, and the chat waits', async (_what, over) => {
    const waiting = await chat();
    answer([{ id: String(waiting._id), ...read(over) }, 'nonsense', null]);
    await expect(readPendingSentiment()).resolves.toBe(0);
    expect(await feelingOf(waiting._id)).toBeNull();
    answer([{ id: String(waiting._id), ...read({ score: 140 }) }]);
    await expect(readPendingSentiment()).resolves.toBe(1);
    expect(await feelingOf(waiting._id)).toMatchObject({ score: 100 });
  });

  it('keeps nothing of an answer that is no list, or about another chat', async () => {
    const waiting = await chat();
    answer('all happy');
    answer([{ id: new Types.ObjectId().toHexString(), ...read() }, read()]);
    await expect(readPendingSentiment()).resolves.toBe(0);
    await expect(readPendingSentiment()).resolves.toBe(0);
    expect(await feelingOf(waiting._id)).toBeNull();
  });

  it('reads a chat again only when the person wrote since, and keeps the last twenty scores', async () => {
    const history = Array.from({ length: 20 }, (_, at) => ({ score: at, at: ago((30 - at) * MINUTE) }));
    const wrote = await chat({ sentiment: kept({ history }) });
    const silent = await chat({ last_inbound_at: ago(6 * MINUTE), last_message_at: new Date(), sentiment: kept() });
    answer([{ id: String(wrote._id), ...read({ score: 12, mood: 'NEGATIVE' }) }, { id: String(silent._id), ...read({ score: 1 }) }]);
    await expect(readPendingSentiment()).resolves.toBe(1);
    expect(promptOf(0)).not.toContain(String(silent._id));
    const scores = (await feelingOf(wrote._id))?.history.map((point) => point.score);
    expect(scores).toEqual([...Array.from({ length: 19 }, (_, at) => at + 1), 12]);
    expect(await feelingOf(silent._id)).toMatchObject({ score: 70 });
    // Read: nothing is waiting any more.
    await expect(readPendingSentiment()).resolves.toBe(0);
    expect(chatMock).toHaveBeenCalledTimes(1);
  });

  it('leaves out spam and chats nobody wrote in', async () => {
    await chat({ status: 'SPAM' });
    await chat({ last_inbound_at: null });
    await expect(readPendingSentiment()).resolves.toBe(0);
    expect(chatMock).not.toHaveBeenCalled();
  });

  it('never overwrites a chat the person wrote in again meanwhile; the next pass reads it', async () => {
    const waiting = await chat();
    chatMock.mockImplementationOnce(async () => {
      await SocialConversationModel.updateOne({ _id: waiting._id }, { $set: { last_inbound_at: new Date(Date.now() + 1000) } });
      return { ok: true, content: JSON.stringify({ results: [{ id: String(waiting._id), ...read() }] }), model: 'gpt' };
    });
    await readPendingSentiment();
    expect(await feelingOf(waiting._id)).toBeNull();
    answer([{ id: String(waiting._id), ...read({ score: 33 }) }]);
    await readPendingSentiment();
    expect(await feelingOf(waiting._id)).toMatchObject({ score: 33 });
  });

  it('reads the latest first, five at a time and thirty in a pass', async () => {
    const ids: string[] = [];
    for (let at = 0; at < 31; at += 1) ids.push(String((await chat({ last_message_at: ago(at * MINUTE) }))._id));
    chatMock.mockResolvedValue({ ok: true, content: '{"results":[]}', model: 'gpt' });
    await expect(readPendingSentiment()).resolves.toBe(0);
    expect(chatMock.mock.calls.map(([call]) => call.detail)).toEqual(Array.from({ length: 6 }, () => '5 chats'));
    const asked = chatMock.mock.calls.flatMap((_, call) => [...promptOf(call).matchAll(/"id":"([a-f\d]{24})"/g)].map(([, id]) => id));
    expect(asked).toEqual(ids.slice(0, 30));
  });

  it('keeps what it read when the AI stops answering, and leaves the rest for the next pass', async () => {
    const chats: string[] = [];
    for (let at = 0; at < 6; at += 1) chats.push(String((await chat({ last_message_at: ago(at * MINUTE) }))._id));
    answer(chats.slice(0, 5).map((id) => ({ id, ...read() })));
    aiIsOff();
    await expect(readPendingSentiment()).resolves.toBe(5);
    expect(await feelingOf(chats[4])).toMatchObject({ score: 70 });
    expect(await feelingOf(chats[5])).toBeNull();
    answer([{ id: chats[5], ...read() }]);
    await expect(readPendingSentiment()).resolves.toBe(1);
  });

  it('asks nothing when the team turned it off', async () => {
    await chat();
    await SocialDmAutomationModel.updateOne({ key: 'default' }, { $set: { auto_sentiment: false } }, { upsert: true });
    resetDmAutomationCache();
    await expect(readPendingSentiment()).resolves.toBe(0);
    expect(chatMock).not.toHaveBeenCalled();
  });
});

describe('analyseSocialConversation', () => {
  const analyse = (id: string, roles = ['MARKETING_EDITOR']) => socialChatResolvers.Mutation.analyseSocialConversation(undefined, { id }, makeContext({ roles }));

  it('reads one chat at once, also one already read or with the passes off, for everyone who works the DMs', async () => {
    await SocialDmAutomationModel.updateOne({ key: 'default' }, { $set: { auto_sentiment: false } }, { upsert: true });
    const own = await chat({ last_inbound_at: ago(6 * MINUTE), sentiment: kept() });
    for (const role of ['MARKETING_EDITOR', 'CITY_ADMIN', 'MARKETING_MANAGER', 'SUPER_ADMIN']) {
      answer([{ id: String(own._id), ...read({ score: 20, mood: 'MIXED' }) }]);
      await expect(analyse(String(own._id), [role])).resolves.toMatchObject({ conversation: { sentiment: { score: 20, mood: 'MIXED' } } });
    }
    expect((await feelingOf(own._id))?.history.map((point) => point.score)).toEqual([70, 20, 20, 20, 20]);
  });

  it('says when the AI is off or could not read it, and keeps what was there', async () => {
    const own = await chat({ sentiment: kept() });
    aiIsOff();
    await expect(analyse(String(own._id))).rejects.toEqual(refusal('AI_UNAVAILABLE'));
    answer([{ id: String(own._id), ...read({ mood: 'GRUMPY' }) }]);
    await expect(analyse(String(own._id))).rejects.toEqual(refusal('AI_UNREADABLE'));
    expect(await feelingOf(own._id)).toMatchObject({ score: 70 });
  });

  it('is refused for a chat that does not exist, and to anyone else', async () => {
    const id = String((await chat())._id);
    await expect(analyse('nope')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(analyse(new Types.ObjectId().toHexString())).rejects.toEqual(refusal('NOT_FOUND'));
    for (const role of ['USER', 'CRM_MANAGER']) await expect(analyse(id, [role])).rejects.toEqual(refusal('FORBIDDEN'));
    expect(chatMock).not.toHaveBeenCalled();
  });
});
