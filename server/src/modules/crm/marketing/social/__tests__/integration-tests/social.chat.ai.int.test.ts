/**
 * What is read out of the chats, against a real database: the AI's score of
 * each one, its review of a period, and the exports. The AI is faked at the
 * chat client; the prompts are the AI Library's own.
 */
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { openaiChat } from '@services/openai/openai.client';
import { UserModel } from '@modules/access/user/user.model';
import { setAppTimeSettings } from '@utils/app-time';
import { socialChatResolvers } from '../../social.chat.resolver';
import { scorePendingChats, transcriptOf } from '../../social.chat.score';
import { SocialChatSummaryModel } from '../../social.chat.summary';
import { SocialConversationModel, SocialMessageModel, type SocialConversationDoc } from '../../social.conversation.model';
import { SocialAccountModel } from '../../social.model';
import { SocialSettingsModel, resetSocialSettingsCache } from '../../social.settings';
import { processMetaWebhookOutcome } from '../../social.webhook.process';

const chatMock = openaiChat as jest.Mock;
const editor = makeContext({ roles: ['MARKETING_EDITOR'] });
const manager = makeContext({ roles: ['MARKETING_MANAGER'] });
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });
const answer = (body: unknown) => chatMock.mockResolvedValueOnce({ ok: true, content: typeof body === 'string' ? body : JSON.stringify(body), model: 'gpt', usage: null });
const refuseAi = () => chatMock.mockResolvedValueOnce({ ok: false, code: 'DISABLED', status: 0, message: 'This AI feature is switched off.', model: 'gpt' });
const promptOf = (call: number): string => chatMock.mock.calls[call][0].messages[1].content;

let accountId = '';
const chat = (over: Record<string, unknown> = {}) =>
  SocialConversationModel.create({
    account_id: accountId,
    platform: 'INSTAGRAM',
    participant: { external_id: new Types.ObjectId().toHexString(), username: 'asha.k', name: 'Asha' },
    last_inbound_at: new Date(),
    last_message_at: new Date(),
    ...over,
  });
const say = (conversationId: unknown, text: string, over: Record<string, unknown> = {}) =>
  SocialMessageModel.create({ conversation_id: String(conversationId), account_id: accountId, direction: 'IN', text, sent_at: new Date(), status: 'RECEIVED', ...over });

beforeAll(() => setAppTimeSettings({ time_zone: 'Asia/Kolkata', date_format: 'dd MMM yyyy', time_format: 'hh:mm a' }));
beforeEach(async () => {
  resetSocialSettingsCache();
  chatMock.mockReset();
  const account = await SocialAccountModel.create({ provider: 'INSTAGRAM', platform: 'INSTAGRAM', external_id: 'ig-1', name: 'Duncit IG', scopes: [] });
  accountId = String(account._id);
});

describe('scorePendingChats', () => {
  it('scores the chats waiting, in batches, and flags the ones a person must see', async () => {
    const hot = await chat();
    const angry = await chat({ last_message_at: new Date(Date.now() - 1000) });
    const unread = await chat({ last_message_at: new Date(Date.now() - 2000) });
    await chat({ ai_status: 'CLEAN' });
    await chat({ last_inbound_at: null });
    await say(hot._id, 'I want to host a pod');
    answer({
      results: [
        { id: String(hot._id), score: 91.6, label: 'HOT_LEAD', reason: ' Wants to host a pod. ', sentiment: 'POSITIVE', flagged: false, severity: 'HIGH' },
        { id: String(angry._id), score: 140, label: 'COMPLAINT', reason: 'Refund missing.', sentiment: 'ANGRY', flagged: true, severity: 'HIGH' },
        { id: String(unread._id), score: 'high', label: 'GENERAL' },
        'nonsense',
        null,
      ],
    });
    await expect(scorePendingChats()).resolves.toBe(2);

    const [call] = chatMock.mock.calls[0];
    expect(call).toMatchObject({ task: 'marketing.chat_score', json: true, detail: '3 chats' });
    expect(promptOf(0)).toContain(JSON.stringify({ id: String(hot._id), network: 'INSTAGRAM', chat: 'Person: I want to host a pod' }));
    expect(await SocialConversationModel.findById(hot._id).lean()).toMatchObject({
      ai_status: 'CLEAN',
      ai_sentiment: 'POSITIVE',
      ai_severity: null,
      ai_reason: '',
      chat_score: 92,
      chat_label: 'HOT_LEAD',
      chat_score_reason: 'Wants to host a pod.',
      chat_scored_at: expect.any(Date),
    });
    expect(await SocialConversationModel.findById(angry._id).lean()).toMatchObject({ ai_status: 'FLAGGED', ai_sentiment: 'NEUTRAL', ai_severity: 'HIGH', ai_reason: 'Refund missing.', chat_score: 100 });
    // No readable score: it waits for the next pass.
    expect(await SocialConversationModel.findById(unread._id).lean()).toMatchObject({ ai_status: 'PENDING', chat_score: null });
  });

  it('reads the chats in batches of five', async () => {
    for (let i = 0; i < 6; i += 1) await chat();
    answer({ results: [] });
    answer({});
    await expect(scorePendingChats()).resolves.toBe(0);
    expect(chatMock.mock.calls.map(([call]) => call.detail)).toEqual(['5 chats', '1 chats']);
  });

  it('never overwrites a chat the person wrote in again meanwhile', async () => {
    const waiting = await chat();
    chatMock.mockImplementationOnce(async () => {
      await SocialConversationModel.updateOne({ _id: waiting._id }, { $set: { last_inbound_at: new Date(Date.now() + 1000) } });
      return { ok: true, content: JSON.stringify({ results: [{ id: String(waiting._id), score: 10, label: 'GENERAL' }] }), model: 'gpt', usage: null };
    });
    await scorePendingChats();
    expect(await SocialConversationModel.findById(waiting._id).lean()).toMatchObject({ ai_status: 'PENDING', chat_score: null });
  });

  it('leaves the rest waiting when the AI is off or answers nonsense, and asks nothing when Settings turned reading off', async () => {
    await chat();
    refuseAi();
    await expect(scorePendingChats()).resolves.toBe(0);
    answer('not json');
    await expect(scorePendingChats()).resolves.toBe(0);
    await SocialSettingsModel.updateOne({ key: 'default' }, { $set: { auto_triage: false } }, { upsert: true });
    resetSocialSettingsCache();
    await expect(scorePendingChats()).resolves.toBe(0);
    expect(chatMock).toHaveBeenCalledTimes(2);
    expect(await SocialConversationModel.countDocuments({ ai_status: 'PENDING' })).toBe(1);
  });

  it('runs after a webhook brings a DM', async () => {
    chatMock.mockResolvedValue({ ok: true, content: '{"results":[]}', model: 'gpt', usage: null });
    const waiting = await chat({ participant: { external_id: 'igsid-1', username: 'asha.k' } });
    await processMetaWebhookOutcome({
      object: 'instagram',
      entry: [{ id: 'ig-1', messaging: [{ sender: { id: 'igsid-1' }, recipient: { id: 'ig-1' }, timestamp: Date.now(), message: { mid: 'w-1', text: 'Hi' } }] }],
    });
    for (let tries = 0; tries < 50 && chatMock.mock.calls.length === 0; tries += 1) await new Promise((resolve) => setTimeout(resolve, 20));
    expect(chatMock.mock.calls[0][0].task).toBe('marketing.chat_score');
    expect(promptOf(0)).toContain(String(waiting._id));
  });
});

describe('transcriptOf', () => {
  it('reads the latest messages oldest first, with files named and nothing deleted', async () => {
    const own = await chat();
    const start = Date.now();
    const at = (ms: number) => ({ sent_at: new Date(start + ms) });
    await say(own._id, 'First', at(0));
    await say(own._id, 'Menu', { ...at(1), direction: 'OUT', status: 'SENT', attachments: [{ type: 'file', url: 'https://cdn/a.pdf' }] });
    await say(own._id, '', { ...at(2), attachments: [{ type: 'image', url: 'https://cdn/a.png' }] });
    await say(own._id, 'Oops', { ...at(3), direction: 'OUT', status: 'SENT', deleted_at: new Date() });
    await expect(transcriptOf(own.toObject() as unknown as SocialConversationDoc)).resolves.toBe('Person: First\nUs: Menu [file]\nPerson: [image]');
  });
});

describe('scoreSocialConversation', () => {
  const score = (id: string, ctx = editor) => socialChatResolvers.Mutation.scoreSocialConversation(undefined, { id }, ctx);

  it('reads one chat again and hands it back with its score', async () => {
    const own = await chat({ ai_status: 'CLEAN' });
    answer({ results: [{ id: String(own._id), score: 55, label: 'INTERESTED', reason: 'Asked about prices.' }] });
    await expect(score(String(own._id))).resolves.toMatchObject({
      conversation: { chat_score: 55, chat_label: 'INTERESTED', chat_score_reason: 'Asked about prices.', chat_scored_at: expect.any(String) },
    });
  });

  it('says when the AI is off or could not score it, and refuses an unknown chat or person', async () => {
    const id = String((await chat())._id);
    refuseAi();
    await expect(score(id)).rejects.toEqual(refusal('AI_UNAVAILABLE'));
    answer({ results: [{ id, score: null, label: 'GENERAL' }] });
    await expect(score(id)).rejects.toEqual(refusal('AI_UNREADABLE'));
    await expect(score('nope')).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(score(new Types.ObjectId().toHexString())).rejects.toEqual(refusal('NOT_FOUND'));
    await expect(score(id, makeContext({ roles: ['USER'] }))).rejects.toEqual(refusal('FORBIDDEN'));
  });
});

describe('createSocialChatSummary', () => {
  const review = (input: Record<string, unknown>, ctx = editor) =>
    socialChatResolvers.Mutation.createSocialChatSummary(undefined, { input: { period: 'TODAY', ...input } as never }, ctx);

  it('reviews the chats in scope and keeps the review under who asked', async () => {
    const person = await UserModel.create({
      auth: { email: 'dee@duncit.com', phone: { number: '9000000001', extension: '+91' } },
      profile: { first_name: 'Dee', last_name: 'Em' },
    });
    const own = await chat();
    const other = await chat({ platform: 'FACEBOOK', participant: { external_id: 'fb-1' } });
    await say(own._id, 'Is Sunday open?');
    await say(own._id, 'Yes!', { direction: 'OUT', status: 'SENT', sent_at: new Date(Date.now() + 5), attachments: [{ type: 'image', url: 'https://cdn/a.png' }] });
    await say(own._id, 'Never sent', { direction: 'OUT', status: 'FAILED' });
    await say(own._id, 'Old', { sent_at: new Date('2026-01-01') });
    await say(other._id, 'On Facebook');
    answer({
      overview: 'People asked about Sunday.',
      highlights: ['Sunday is popular', 7, ' '],
      questions: ['Is Sunday open?'],
      complaints: 'none',
      hot_chats: [{ conversation_id: String(own._id), why: 'Ready to join' }, { conversation_id: String(other._id), why: 'not in scope' }, { conversation_id: 'invented' }, 'x', null],
      follow_ups: ['Tell Asha the time'],
      tomorrow_plan: ['Post the Sunday pod'],
    });
    const ctx = makeContext({ id: String(person._id), roles: ['MARKETING_EDITOR'] });
    const made = await review({ platform: 'INSTAGRAM', account_id: accountId }, ctx);

    expect(made).toMatchObject({
      platform: 'INSTAGRAM',
      account_id: accountId,
      conversation_id: null,
      period: 'TODAY',
      conversations: 1,
      messages: 2,
      overview: 'People asked about Sunday.',
      highlights: ['Sunday is popular'],
      questions: ['Is Sunday open?'],
      complaints: [],
      hot_chats: [{ conversation_id: String(own._id), person: 'Asha', why: 'Ready to join' }],
      follow_ups: ['Tell Asha the time'],
      tomorrow_plan: ['Post the Sunday pod'],
      created_by_name: 'Dee Em',
    });
    expect(promptOf(0)).toContain(`### ${String(own._id)} · INSTAGRAM · Asha\nPerson: Is Sunday open?\nUs: Yes! [image]`);
    expect(promptOf(0)).not.toContain('On Facebook');
    expect(promptOf(0)).toContain('NETWORK: INSTAGRAM');
    const list = (args: Record<string, unknown>) => socialChatResolvers.Query.socialChatSummaries(undefined, args, editor);
    expect((await list({ platform: 'INSTAGRAM' })).map((one) => one.id)).toEqual([made.id]);
    await expect(list({ platform: 'X' })).resolves.toEqual([]);
    await expect(list({ conversation_id: String(own._id) })).resolves.toEqual([]);
    expect(() => socialChatResolvers.Query.socialChatSummaries(undefined, {}, makeContext({ roles: ['CLUB_ADMIN'] }))).toThrow();
  });

  it('reviews every network, or one chat, and lists at most what is asked for', async () => {
    const own = await chat();
    await say(own._id, 'Hi');
    answer({ overview: 'One' });
    answer({ overview: 'Two' });
    await review({});
    expect(promptOf(0)).toContain('NETWORK: all networks');
    await review({ conversation_id: String(own._id) });
    const list = (args: Record<string, unknown>) => socialChatResolvers.Query.socialChatSummaries(undefined, args, editor);
    expect((await list({})).map((one) => [one.overview, one.created_by_name])).toEqual(expect.arrayContaining([['One', ''], ['Two', '']]));
    expect((await list({ conversation_id: String(own._id) })).map((one) => one.overview)).toEqual(['Two']);
    await expect(list({ limit: 1 })).resolves.toHaveLength(1);
    await expect(list({ limit: 0 })).resolves.toHaveLength(1);
  });

  it('keeps nothing when there are no messages, the chat is not known, the AI is off or the answer has no overview', async () => {
    await expect(review({})).rejects.toEqual(refusal('NOTHING_TO_REVIEW'));
    await expect(review({ conversation_id: 'nope' })).rejects.toEqual(refusal('BAD_USER_INPUT'));
    await say((await chat())._id, 'Hi');
    refuseAi();
    await expect(review({})).rejects.toEqual(refusal('AI_UNAVAILABLE'));
    answer({ overview: '' });
    await expect(review({})).rejects.toEqual(refusal('AI_UNREADABLE'));
    expect(() => review({}, makeContext({ roles: ['USER'] }))).toThrow();
    expect(await SocialChatSummaryModel.countDocuments()).toBe(0);
  });
});

describe('exportSocialChats', () => {
  const run = (input: Record<string, unknown>, ctx = manager) =>
    socialChatResolvers.Mutation.exportSocialChats(undefined, { input: { period: 'ALL', format: 'CSV', ...input } as never }, ctx);

  async function seed() {
    const own = await chat({ chat_score: 80, chat_label: 'HOT_LEAD' });
    const handled = await SocialAccountModel.create({ provider: 'X', platform: 'X', external_id: 'x-1', name: '', handle: 'duncit', scopes: [] });
    const second = await chat({ account_id: String(handled._id), participant: { external_id: 'p-2', username: 'ravi' } });
    await say(own._id, '=HYPERLINK("http://evil")', { sent_at: new Date('2026-11-29T04:30:00.000Z') });
    await say(own._id, 'See "this"', {
      sent_at: new Date('2026-11-29T04:31:00.000Z'),
      direction: 'OUT',
      status: 'SENT',
      sent_by_name: 'Dee',
      attachments: [{ type: 'file', url: 'https://cdn/a.pdf' }],
      links: [{ url: 'https://duncit.com/a', short_url: 'https://duncit.com/Ab12', short_link_id: 'l1' }],
    });
    await say(second._id, 'Hello', { sent_at: new Date('2026-11-29T04:32:00.000Z') });
    return own;
  }

  it('writes a row per message, quoted, with a formula made harmless', async () => {
    const own = await seed();
    // An account disconnected since leaves its chats without a name.
    const orphan = await chat({ account_id: new Types.ObjectId().toHexString(), participant: { external_id: 'p-3' } });
    await say(orphan._id, 'Last', { sent_at: new Date('2026-11-29T04:33:00.000Z') });
    const file = await run({});
    expect(file.content.split('\r\n')[4]).toContain('"INSTAGRAM","","p-3"');
    expect(file).toMatchObject({ mime_type: 'text/csv', conversations: 3, messages: 4, truncated: false, filename: expect.stringMatching(/^duncit-chats-all-\d{4}-\d{2}-\d{2}\.csv$/) });
    const lines = file.content.split('\r\n');
    expect(lines[0]).toBe('conversation_id,network,account,person,username,score,label,direction,sent_at,sent_by,text,attachments,links');
    expect(lines[1]).toBe(`"${String(own._id)}","INSTAGRAM","Duncit IG","Asha","asha.k","80","HOT_LEAD","IN","29 Nov 2026, 10:00 AM","Asha","'=HYPERLINK(""http://evil"")","",""`);
    expect(lines[2]).toContain('"Dee","See ""this""","https://cdn/a.pdf","https://duncit.com/Ab12 (https://duncit.com/a)"');
    expect(lines[3]).toContain('"INSTAGRAM","duncit","ravi","ravi","","","IN"');
  });

  it('writes the conversations as data, or as a transcript to read', async () => {
    const own = await seed();
    const data = JSON.parse((await run({ format: 'JSON' })).content) as { person: string; score: number | null; messages: unknown[] }[];
    expect(data.map((one) => [one.person, one.score, one.messages.length])).toEqual([['Asha', 80, 2], ['ravi', null, 1]]);
    const text = await run({ format: 'TXT', conversation_id: String(own._id), platform: 'INSTAGRAM' });
    expect(text).toMatchObject({ mime_type: 'text/plain', conversations: 1, filename: expect.stringMatching(/^duncit-chats-instagram-.*\.txt$/) });
    expect(text.content).toBe('INSTAGRAM · Duncit IG · Asha\n[29 Nov 2026, 10:00 AM] Asha: =HYPERLINK("http://evil")\n[29 Nov 2026, 10:01 AM] Dee: See "this" https://cdn/a.pdf');
  });

  it('is refused with nothing to export, and to anyone but a manager', async () => {
    await expect(run({ period: 'TODAY' })).rejects.toEqual(refusal('NOTHING_TO_EXPORT'));
    expect(() => run({}, editor)).toThrow();
  });
});
