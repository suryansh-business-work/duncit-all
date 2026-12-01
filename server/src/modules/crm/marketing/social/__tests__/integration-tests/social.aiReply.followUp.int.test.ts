/**
 * The one follow-up the AI may send when a person goes quiet, against a real
 * database: only after our own message, inside Meta's window, once a lull, and
 * never instead of a person. Meta and the AI are faked.
 */
jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/meta.messaging', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/providers/meta.messaging'),
  sendPageMessage: jest.fn(),
}));

import { Types } from 'mongoose';
import { openaiChat } from '@services/openai/openai.client';
import { AskDuncitKnowledgeModel } from '@modules/ai/askDuncit/knowledge/askDuncitKnowledge.model';
import { appFormat, setAppTimeSettings } from '@utils/app-time';
import { sendPageMessage } from '../../providers/meta.messaging';
import { AI_REPLY_RULE, runFollowUps } from '../../social.aiReply';
import { SocialDmAutomationModel, resetDmAutomationCache, type DmAutomation } from '../../social.automation.settings';
import { SocialAutoReplyModel } from '../../social.autoReply.model';
import { SocialConversationModel, SocialMessageModel } from '../../social.conversation.model';
import { socialCredentials } from '../../social.credentials';
import { recordDm } from '../../social.dm.ingest';
import { SocialAccountModel } from '../../social.model';
import { resetSocialSettingsCache } from '../../social.settings';

const m = (fn: unknown) => fn as jest.Mock;
const chatMock = m(openaiChat);
const CREDS = { clientId: 'app-1', clientSecret: 'app-secret', redirectUri: 'https://api/cb', version: 'v23.0', configId: '' };
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const PERSON = 'igsid-1';
const NUDGE = 'Still keen on Sunday?';

let accountId = '';
let mids = 0;
const ago = (ms: number) => new Date(Date.now() - ms);

async function automation(over: Partial<DmAutomation> = {}) {
  await SocialDmAutomationModel.updateOne({ key: 'default' }, { $set: { follow_up_enabled: true, follow_up_hours: 4, ai_reply_disclosure: '', ...over } }, { upsert: true });
  resetDmAutomationCache();
}

const say = (conversationId: string, direction: 'IN' | 'OUT', text: string, sent_at: Date) =>
  SocialMessageModel.create({
    conversation_id: conversationId,
    account_id: accountId,
    external_id: `m-${(mids += 1)}`,
    direction,
    text,
    sent_at,
    status: direction === 'IN' ? 'RECEIVED' : 'SENT',
  });

/** A chat we answered `quietFor` ago, whose person wrote a minute before that and nothing since. */
async function quiet(quietFor = 5 * HOUR, over: Record<string, unknown> = {}): Promise<string> {
  const doc = await SocialConversationModel.create({
    account_id: accountId,
    platform: 'INSTAGRAM',
    participant: { external_id: PERSON, username: 'asha.k' },
    status: 'REPLIED',
    last_inbound_at: ago(quietFor + MINUTE),
    last_message_at: ago(quietFor),
    ai_reply: { enabled: true, at: new Date() },
    ...over,
  });
  const id = String(doc._id);
  await say(id, 'IN', 'Is Sunday open?', ago(quietFor + MINUTE));
  await say(id, 'OUT', 'Yes, at 7 AM!', ago(quietFor));
  return id;
}

const answers = (body: unknown) => chatMock.mockResolvedValueOnce({ ok: true, content: JSON.stringify(body), model: 'gpt', usage: undefined });
const nudges = (text = NUDGE) => answers({ action: 'REPLY', reason: 'ANSWERED', reply: text });
const chatDoc = (id: string) => SocialConversationModel.findById(id).lean();
const sentWords = () => m(sendPageMessage).mock.calls.map(([, , message]) => (message as { text: string }).text);

beforeAll(async () => {
  setAppTimeSettings({ time_zone: 'Asia/Kolkata', date_format: 'dd MMM yyyy', time_format: 'hh:mm a' });
  await Promise.all([AskDuncitKnowledgeModel.syncIndexes(), SocialAutoReplyModel.init()]);
}, 60_000);

beforeEach(async () => {
  resetDmAutomationCache();
  resetSocialSettingsCache();
  for (const fn of [openaiChat, sendPageMessage, socialCredentials]) m(fn).mockReset();
  m(socialCredentials).mockResolvedValue(CREDS);
  m(sendPageMessage).mockImplementation(async () => ({ external_id: `mid.out-${(mids += 1)}`, recipient_id: PERSON }));
  const account = await SocialAccountModel.create({
    provider: 'INSTAGRAM',
    platform: 'INSTAGRAM',
    external_id: `ig-${new Types.ObjectId().toHexString()}`,
    name: 'Duncit IG',
    access_token: 'plain-token',
    scopes: ['instagram_manage_messages'],
    meta: { login: 'FACEBOOK', page_id: 'page-1' },
  });
  accountId = String(account._id);
  await automation();
});

describe('a follow-up', () => {
  it('is sent once to a person gone quiet after our answer, as the AI', async () => {
    const id = await quiet();
    const [, last] = await SocialMessageModel.find({ conversation_id: id }).sort({ sent_at: 1 }).lean();
    nudges();
    await expect(runFollowUps()).resolves.toBe(1);
    expect(chatMock.mock.calls[0][0].messages[1].content).toContain('PURPOSE: FOLLOW_UP');
    expect(sentWords()).toEqual([NUDGE]);
    expect(await SocialAutoReplyModel.findOne({ conversation_id: id }).lean()).toMatchObject({ trigger_key: `${accountId}:follow-up:${String(last._id)}`, kind: 'AI_CHAT', rule_id: AI_REPLY_RULE, status: 'SENT' });

    const after = await chatDoc(id);
    expect(after?.ai_reply.followed_up_for).toEqual(after?.last_inbound_at);
    expect(after).toMatchObject({ status: 'REPLIED', ai_reply: { paused_at: null } });
    // As quiet again as before: the lull has had its one.
    await SocialConversationModel.updateOne({ _id: id }, { $set: { last_message_at: ago(5 * HOUR) } });
    await expect(runFollowUps()).resolves.toBe(0);
    expect(chatMock).toHaveBeenCalledTimes(1);
  });

  it('is sent again only after they wrote and went quiet once more', async () => {
    const id = await quiet();
    nudges();
    await runFollowUps();
    await SocialConversationModel.updateOne({ _id: id }, { $set: { last_inbound_at: ago(5 * HOUR - 10 * MINUTE), last_message_at: ago(5 * HOUR - 20 * MINUTE), status: 'REPLIED' } });
    nudges('One seat left?');
    await expect(runFollowUps()).resolves.toBe(1);
    expect(sentWords()).toEqual([NUDGE, 'One seat left?']);
  });

  it('is one when two processes run the clock at the same time', async () => {
    await quiet();
    chatMock.mockResolvedValue({ ok: true, content: JSON.stringify({ action: 'REPLY', reply: NUDGE }), model: 'gpt' });
    const sent = await Promise.all([runFollowUps(), runFollowUps()]);
    expect([...sent].sort((a, b) => a - b)).toEqual([0, 1]);
    expect(sentWords()).toEqual([NUDGE]);
  });

  it('is also sent in a chat nobody switched while the team answers every chat', async () => {
    await automation({ ai_reply_all_chats: true });
    const id = await quiet(5 * HOUR, { ai_reply: {} });
    nudges();
    await expect(runFollowUps()).resolves.toBe(1);
    expect((await chatDoc(id))?.ai_reply.followed_up_for).toBeInstanceOf(Date);
  });

  it('is sent in a chat from before the AI answered any, too', async () => {
    await automation({ ai_reply_all_chats: true });
    const id = await quiet();
    await SocialConversationModel.collection.updateOne({ _id: new Types.ObjectId(id) }, { $unset: { ai_reply: 1 } });
    nudges();
    await expect(runFollowUps()).resolves.toBe(1);
    expect(sentWords()).toEqual([NUDGE]);
    await expect(runFollowUps()).resolves.toBe(0);
  });

  it('says it is the AI when it never did, and waits in Approvals when answers do', async () => {
    await automation({ ai_reply_disclosure: 'I am Duncit AI.', ai_reply_approval: true });
    const id = await quiet();
    nudges();
    await expect(runFollowUps()).resolves.toBe(1);
    expect(sendPageMessage).not.toHaveBeenCalled();
    expect(await SocialAutoReplyModel.findOne({ conversation_id: id }).lean()).toMatchObject({ status: 'AWAITING_APPROVAL', text: `I am Duncit AI.\n\n${NUDGE}` });
  });

  it('is the longest quiet first, ten in a pass', async () => {
    for (let at = 0; at < 11; at += 1) await quiet(5 * HOUR + at * MINUTE, { participant: { external_id: `p-${at}` } });
    chatMock.mockResolvedValue({ ok: true, content: JSON.stringify({ action: 'REPLY', reply: NUDGE }), model: 'gpt' });
    await expect(runFollowUps()).resolves.toBe(10);
    expect((await SocialConversationModel.find({ 'ai_reply.followed_up_for': null }).lean()).map((one) => one.participant.external_id)).toEqual(['p-0']);
  });
});

describe('no follow-up', () => {
  it.each<[string, number, Record<string, unknown>, Partial<DmAutomation>]>([
    ['before the hours the team set', 4 * HOUR - MINUTE, {}, {}],
    ['within the last hour of Meta’s window', 23 * HOUR, {}, {}],
    ['when the team switched follow-ups off', 5 * HOUR, {}, { follow_up_enabled: false }],
    ['when the AI is off for every chat', 5 * HOUR, {}, { ai_reply_enabled: false }],
    ['in a chat the AI does not answer', 5 * HOUR, { ai_reply: { enabled: false } }, {}],
    ['in a chat paused for a person', 5 * HOUR, { ai_reply: { enabled: true, paused_at: new Date(), pause_reason: 'SENSITIVE' } }, {}],
    ['to somebody who opted out', 5 * HOUR, { opted_out: true }, {}],
    ['in a chat marked done', 5 * HOUR, { status: 'DONE' }, {}],
    ['in a chat waiting for our answer', 5 * HOUR, { status: 'OPEN' }, {}],
    ['in a chat marked spam', 5 * HOUR, { status: 'SPAM' }, {}],
  ])('%s', async (_why, quietFor, over, settings) => {
    await automation(settings);
    await quiet(quietFor, over);
    await expect(runFollowUps()).resolves.toBe(0);
    expect(chatMock).not.toHaveBeenCalled();
  });

  it('outside the team’s hours; it goes when they open', async () => {
    const now = new Date();
    const time = (hours: number) => appFormat(new Date(now.getTime() + hours * HOUR), 'HH:mm');
    await automation({ ai_reply_schedule: 'BETWEEN', ai_reply_from: time(2), ai_reply_to: time(4) });
    await quiet();
    await expect(runFollowUps(now)).resolves.toBe(0);
    nudges();
    await expect(runFollowUps(new Date(now.getTime() + 3 * HOUR))).resolves.toBe(1);
  });

  it('when the last word is theirs, whatever the chat’s status says', async () => {
    const id = await quiet();
    await say(id, 'IN', 'ok', ago(4 * HOUR + MINUTE));
    await expect(runFollowUps()).resolves.toBe(0);
    expect(chatMock).not.toHaveBeenCalled();
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ['it would be a chat for a person', { action: 'HANDOFF', reason: 'SENSITIVE', reply: '' }],
    ['it may not go', { action: 'REPLY', reply: 'Only ₹5 today!' }],
    ['it cannot be read', { reply: NUDGE }],
  ])('when %s: nothing is sent, nobody is called, and it is not tried again', async (_why, body) => {
    const id = await quiet();
    answers(body);
    await expect(runFollowUps()).resolves.toBe(0);
    expect(sendPageMessage).not.toHaveBeenCalled();
    expect(await chatDoc(id)).toMatchObject({ status: 'REPLIED', ai_reply: { paused_at: null } });
    await expect(runFollowUps()).resolves.toBe(0);
    expect(chatMock).toHaveBeenCalledTimes(1);
  });

  it('when they write while it is being written', async () => {
    const id = await quiet();
    chatMock.mockImplementationOnce(async () => {
      await recordDm({ account_id: accountId, platform: 'INSTAGRAM', participant_id: PERSON, direction: 'IN', external_id: 'in-late', text: 'Back!', sent_at: new Date() });
      return { ok: true, content: JSON.stringify({ action: 'REPLY', reply: NUDGE }), model: 'gpt' };
    });
    await expect(runFollowUps()).resolves.toBe(0);
    expect(sendPageMessage).not.toHaveBeenCalled();
    expect((await chatDoc(id))?.ai_reply.due_at).toBeInstanceOf(Date);
  });

  it('once the chat had its answers for the day', async () => {
    await automation({ ai_reply_chat_cap: 1 });
    const id = await quiet();
    await SocialAutoReplyModel.create({ trigger_key: 'k', rule_id: AI_REPLY_RULE, kind: 'AI_CHAT', account_id: accountId, conversation_id: id, text: 't', status: 'SENT' });
    await expect(runFollowUps()).resolves.toBe(0);
    expect(chatMock).not.toHaveBeenCalled();
    expect((await chatDoc(id))?.ai_reply.paused_at).toBeNull();
  });

  it('when the AI or the network fails, and the other chats still get theirs', async () => {
    const failing = await quiet(6 * HOUR);
    const working = await quiet(5 * HOUR, { participant: { external_id: 'igsid-2' } });
    chatMock.mockImplementation(async ({ detail }: { detail: string }) =>
      detail.endsWith(working) ? { ok: true, content: JSON.stringify({ action: 'REPLY', reply: NUDGE }), model: 'gpt' } : { ok: false, code: 'DISABLED', status: 0, message: 'off', model: 'gpt' }
    );
    await expect(runFollowUps()).resolves.toBe(1);
    expect((await SocialAutoReplyModel.find().lean()).map((one) => one.conversation_id)).toEqual([working]);
    expect(await chatDoc(failing)).toMatchObject({ status: 'REPLIED', ai_reply: { paused_at: null, due_at: null } });
  });
});
