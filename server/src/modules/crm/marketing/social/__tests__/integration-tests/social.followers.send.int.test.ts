/**
 * Messages to followers against a real database: who can be messaged and why
 * not, one message, one recorded by hand, "Do not message", and one message to
 * several, queued and sent one by one inside its limits. The networks are faked
 * at their messaging providers.
 */
jest.mock('@modules/crm/marketing/social/social.credentials', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/social.credentials'),
  socialCredentials: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/meta.messaging', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/providers/meta.messaging'),
  sendPageMessage: jest.fn(),
}));
jest.mock('@modules/crm/marketing/social/providers/x.messaging', () => ({
  ...jest.requireActual('@modules/crm/marketing/social/providers/x.messaging'),
  sendXMessage: jest.fn(),
}));
jest.mock('@config/runtimeEnv', () => ({ getRuntimeEnvValue: jest.fn(async () => '') }));

import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { SocialApiError } from '../../providers/http';
import { sendPageMessage } from '../../providers/meta.messaging';
import { sendXMessage } from '../../providers/x.messaging';
import { cancelBulk, previewBulk, queueBulk, runDueFollowerMessages } from '../../followers/follower.bulk';
import { SocialFollowerMessageModel, SocialFollowerModel, type SocialFollowerDoc } from '../../followers/follower.model';
import { reachContext, reachNowFilter, reachOf } from '../../followers/follower.reach';
import { socialFollowerResolvers } from '../../followers/follower.resolver';
import { DO_NOT_MESSAGE_MAX, messageFollower, recordByHand, setDoNotMessage } from '../../followers/follower.send';
import { SocialFollowerSettingsModel } from '../../followers/follower.settings';
import { followerMessagesTable, followersTable } from '../../followers/follower.table';
import { SocialConversationModel, SocialMessageModel } from '../../social.conversation.model';
import { socialCredentials } from '../../social.credentials';
import { SocialAccountModel } from '../../social.model';
import { SocialSettingsModel, resetSocialSettingsCache } from '../../social.settings';

jest.setTimeout(30_000);

const m = (fn: unknown) => fn as jest.Mock;
const CREDS = { clientId: 'app', clientSecret: 's', redirectUri: 'https://api/cb', version: 'v23.0', configId: '' };
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const USER = { id: new Types.ObjectId().toHexString(), email: 'dee@duncit.com' };
const refusal = (code: string) => expect.objectContaining({ extensions: expect.objectContaining({ code }) });

const account = (over: Record<string, unknown> = {}) =>
  SocialAccountModel.create({
    provider: 'INSTAGRAM',
    platform: 'INSTAGRAM',
    external_id: new Types.ObjectId().toHexString(),
    name: 'Duncit IG',
    access_token: 'tok',
    scopes: ['instagram_manage_messages'],
    meta: { login: 'FACEBOOK', page_id: 'page-1' },
    ...over,
  });
const xAccount = (over: Record<string, unknown> = {}) => account({ provider: 'X', platform: 'X', name: 'Duncit X', scopes: ['dm.read', 'dm.write'], meta: {}, ...over });

let made = 0;
const follower = async (acc: { _id: unknown; platform: string }, over: Record<string, unknown> = {}): Promise<SocialFollowerDoc> => {
  made += 1;
  const doc = await SocialFollowerModel.create({
    account_id: String(acc._id),
    platform: acc.platform,
    external_id: `p${made}`,
    username: `person${made}`,
    username_key: `person${made}`,
    name: 'Asha Kumar',
    state: 'FOLLOWING',
    sources: ['NETWORK'],
    first_seen_at: new Date(),
    last_seen_at: new Date(),
    ...over,
  });
  return (await SocialFollowerModel.findById(doc._id).lean<SocialFollowerDoc>()) as SocialFollowerDoc;
};
/** The chat of a follower who wrote `ago` milliseconds ago. */
const wrote = (person: SocialFollowerDoc, ago = HOUR, over: Record<string, unknown> = {}) =>
  SocialConversationModel.create({
    account_id: person.account_id,
    platform: person.platform,
    participant: { external_id: person.external_id, username: person.username },
    last_inbound_at: new Date(Date.now() - ago),
    last_message_at: new Date(Date.now() - ago),
    ...over,
  });
const idOf = (person: SocialFollowerDoc) => String(person._id);
const reach = async (person: SocialFollowerDoc) => reachOf(person, await reachContext([person]));
const log = () => SocialFollowerMessageModel.find().sort({ _id: 1 }).lean();
const settings = (over: Record<string, unknown>) => SocialFollowerSettingsModel.updateOne({ key: 'default' }, { $set: { bulk_schedule: 'ALWAYS', ...over } }, { upsert: true });
const LATER = () => Date.now() + HOUR;

beforeAll(() => Promise.all([SocialFollowerModel.init(), SocialFollowerMessageModel.init(), SocialConversationModel.init(), SocialMessageModel.init(), SocialAccountModel.init()]), 60_000);
beforeEach(async () => {
  resetSocialSettingsCache();
  for (const fn of [sendPageMessage, sendXMessage, socialCredentials]) m(fn).mockReset();
  m(socialCredentials).mockResolvedValue(CREDS);
  let sent = 0;
  for (const fn of [sendPageMessage, sendXMessage]) m(fn).mockImplementation(async () => ({ external_id: `out-${(sent += 1)}`, recipient_id: 'p' }));
  await settings({});
});

describe('whether a follower can be messaged', () => {
  it('on Instagram: only one who wrote, inside the window', async () => {
    const ig = await account();
    const silent = await follower(ig);
    const fresh = await follower(ig);
    const old = await follower(ig);
    const chat = await wrote(fresh);
    await wrote(old, 2 * DAY);
    expect(await reach(silent)).toMatchObject({ reach: 'BY_HAND', reason: 'NEVER_WROTE', bulk: 'NEVER_WROTE', conversation_id: null, window_state: null });
    expect(await reach(fresh)).toMatchObject({ reach: 'NOW', reason: 'READY', bulk: 'READY', conversation_id: String(chat._id), window_state: 'OPEN', window_closes_at: expect.any(Date) });
    expect(await reach(old)).toMatchObject({ reach: 'BY_HAND', reason: 'WINDOW_CLOSED', window_state: 'CLOSED', window_closes_at: null });
  });

  it('on Instagram with the human agent reply: up to 7 days one by one, never in a send to several', async () => {
    await SocialSettingsModel.updateOne({ key: 'default' }, { $set: { human_agent_replies: true } }, { upsert: true });
    resetSocialSettingsCache();
    const person = await follower(await account());
    await wrote(person, 2 * DAY);
    expect(await reach(person)).toMatchObject({ reach: 'NOW', bulk: 'WINDOW_CLOSED', window_state: 'HUMAN_AGENT' });
  });

  it('known from a file by username: through the chat of that username', async () => {
    const ig = await account();
    const person = await follower(ig, { external_id: '', username: 'Mia.R', username_key: 'mia.r' });
    const chat = await wrote({ ...person, external_id: 'igsid-mia', username: 'mia.r' });
    expect(await reach(person)).toMatchObject({ reach: 'NOW', conversation_id: String(chat._id) });
  });

  it('on X: one whose messages it takes, or who wrote; several only of those who wrote', async () => {
    const x = await xAccount();
    const open = await follower(x, { receives_dm: true });
    const unsaid = await follower(x);
    const closed = await follower(x, { receives_dm: false });
    const closedButWrote = await follower(x, { receives_dm: false });
    const nameOnly = await follower(x, { external_id: '' });
    await wrote(closedButWrote, 40 * DAY);
    expect(await reach(open)).toMatchObject({ reach: 'NOW', bulk: 'NEVER_WROTE', window_state: null });
    expect(await reach(unsaid)).toMatchObject({ reach: 'NOW' });
    expect(await reach(closed)).toMatchObject({ reach: 'NONE', reason: 'DMS_CLOSED' });
    expect(await reach(closedButWrote)).toMatchObject({ reach: 'NOW', bulk: 'READY' });
    expect(await reach(nameOnly)).toMatchObject({ reach: 'BY_HAND', reason: 'NO_ID' });
  });

  it.each([
    ['THREADS', { reach: 'BY_HAND', reason: 'NO_API' }],
    ['LINKEDIN', { reach: 'BY_HAND', reason: 'NO_API' }],
    ['YOUTUBE', { reach: 'NONE', reason: 'NO_API' }],
  ])('on %s, which has no messages here', async (platform, expected) => {
    const acc = await account({ provider: platform, platform });
    expect(await reach(await follower(acc))).toMatchObject(expected);
  });

  it.each<[string, Record<string, unknown>]>([
    ['it must be reconnected', { status: 'EXPIRED' }],
    ['it lacks the permission', { scopes: [] }],
    ['it is linked to no Page', { meta: {} }],
  ])('by hand only, when the account cannot send because %s', async (_why, over) => {
    const person = await follower(await account(over));
    await wrote(person);
    expect(await reach(person)).toMatchObject({ reach: 'BY_HAND', reason: 'ACCOUNT_NOT_READY' });
  });

  it('never, once they asked not to be, were marked, or left', async () => {
    const ig = await account();
    const optedOut = await follower(ig);
    await wrote(optedOut, HOUR, { opted_out: true });
    const marked = await follower(ig, { do_not_message: true });
    const left = await follower(ig, { state: 'LEFT' });
    await wrote(left);
    expect(await reach(optedOut)).toMatchObject({ reach: 'NONE', reason: 'OPTED_OUT' });
    expect(await reach(marked)).toMatchObject({ reach: 'NONE', reason: 'DO_NOT_MESSAGE' });
    expect(await reach(left)).toMatchObject({ reach: 'NONE', reason: 'LEFT' });
  });

  it('is the same to the list’s filter as to each row', async () => {
    const [ig, x, dead] = [await account(), await xAccount(), await account({ status: 'EXPIRED' })];
    const people = [
      await follower(ig),
      await follower(ig),
      await follower(ig, { external_id: '', username: 'mia', username_key: 'mia' }),
      await follower(ig, { do_not_message: true }),
      await follower(ig),
      await follower(x, { receives_dm: true }),
      await follower(x, { receives_dm: false }),
      await follower(x, { receives_dm: false }),
      await follower(x, { external_id: '' }),
      await follower(x),
      await follower(dead),
    ];
    await wrote(people[0]);
    await wrote(people[1], 2 * DAY);
    await wrote({ ...people[2], external_id: 'igsid' });
    await wrote(people[3]);
    await wrote(people[4], HOUR, { opted_out: true });
    await wrote(people[7]);
    await wrote(people[9], HOUR, { opted_out: true });
    await wrote(people[10]);
    const ctx = await reachContext(people);
    const now = people.filter((person) => reachOf(person, ctx).reach === 'NOW').map(idOf);
    const { rows } = await followersTable({ reachable: true, query: { page_size: 100 } });
    expect(rows.map((row) => row.id).sort()).toEqual([...now].sort());
    expect(now).toEqual([people[0], people[2], people[5], people[7]].map(idOf));
  });

  it('is nobody to the filter when no account can send', async () => {
    await follower(await account({ status: 'EXPIRED' }));
    await expect(reachNowFilter()).resolves.toBeNull();
    expect((await followersTable({ reachable: true })).total).toBe(0);
  });
});

describe('one message', () => {
  it('goes through the chat with {name} filled in, and is logged and counted', async () => {
    const person = await follower(await account());
    const chat = await wrote(person);
    const answer = await socialFollowerResolvers.Mutation.sendSocialFollowerMessage(undefined, { input: { follower_id: idOf(person), text: ' Hi {name}! ' } }, makeContext({ roles: ['MARKETING_EDITOR'] }));
    expect(m(sendPageMessage).mock.calls[0][1]).toEqual({ id: person.external_id });
    expect(m(sendPageMessage).mock.calls[0][2]).toMatchObject({ text: 'Hi Asha!', messaging_type: 'RESPONSE' });
    expect(answer).toMatchObject({ message: { status: 'SENT', way: 'DIRECT', text: 'Hi Asha!', account_name: 'Duncit IG', batch_id: null, conversation_id: String(chat._id) }, follower: { messages_sent: 1, last_messaged_at: expect.any(String) } });
    expect(await SocialMessageModel.countDocuments({ conversation_id: String(chat._id), direction: 'OUT', status: 'SENT', automation_rule_id: '' })).toBe(1);
  });

  it('may be the first to a follower on X, in a chat made for it', async () => {
    const person = await follower(await xAccount(), { receives_dm: true });
    await messageFollower({ follower_id: idOf(person), text: 'Hello' }, USER);
    expect(m(sendXMessage).mock.calls[0][1]).toBe(person.external_id);
    const chat = await SocialConversationModel.findOne().lean();
    expect(chat).toMatchObject({ account_id: person.account_id, platform: 'X', participant: { external_id: person.external_id, username: person.username, name: 'Asha Kumar' }, status: 'REPLIED', last_inbound_at: null });
    expect(await log()).toEqual([expect.objectContaining({ status: 'SENT', conversation_id: String(chat?._id) })]);
  });

  it('that X refused stays in the log and in its chat, with the reason', async () => {
    const person = await follower(await xAccount());
    m(sendXMessage).mockRejectedValueOnce(new SocialApiError('X', 403, 'You cannot send messages to this user', false));
    await expect(messageFollower({ follower_id: idOf(person), text: 'Hello' }, USER)).rejects.toEqual(refusal('SEND_FAILED'));
    const chat = await SocialConversationModel.findOne().lean();
    expect(await log()).toEqual([expect.objectContaining({ status: 'FAILED', reason: 'REFUSED', error: expect.stringContaining('not sent'), conversation_id: String(chat?._id) })]);
    expect((await SocialFollowerModel.findById(person._id).lean())?.messages_sent).toBe(0);
  });

  it('that never reached the network leaves no empty chat behind', async () => {
    const person = await follower(await xAccount());
    m(socialCredentials).mockResolvedValue(null);
    await expect(messageFollower({ follower_id: idOf(person), text: 'Hello' }, USER)).rejects.toEqual(refusal('NOT_CONFIGURED'));
    expect(await SocialConversationModel.countDocuments()).toBe(0);
    expect(await log()).toEqual([expect.objectContaining({ status: 'FAILED', conversation_id: '' })]);
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['nothing in it', { text: '  ' }, 'BAD_USER_INPUT'],
    ['a blank left to fill in', { text: 'On [day]' }, 'BAD_USER_INPUT'],
    ['more than the network takes', { text: 'x'.repeat(1001) }, 'BAD_USER_INPUT'],
    ['nobody it is for', { follower_id: 'nope' }, 'NOT_FOUND'],
    ['a follower who is gone', { follower_id: new Types.ObjectId().toHexString() }, 'NOT_FOUND'],
  ])('is refused with %s, and nothing is logged', async (_what, over, code) => {
    const person = await follower(await account());
    await wrote(person);
    await expect(messageFollower({ follower_id: idOf(person), text: 'Hi', ...over }, USER)).rejects.toEqual(refusal(code));
    expect(sendPageMessage).not.toHaveBeenCalled();
    expect(await log()).toEqual([]);
  });

  it('goes with its brackets when the sender says they are meant', async () => {
    const person = await follower(await account());
    await wrote(person);
    await messageFollower({ follower_id: idOf(person), text: '[Duncit] Hi', allow_placeholders: true }, USER);
    expect(m(sendPageMessage).mock.calls[0][2].text).toBe('[Duncit] Hi');
  });

  it('is refused to somebody who cannot be messaged, with why', async () => {
    const person = await follower(await account());
    await expect(messageFollower({ follower_id: idOf(person), text: 'Hi' }, USER)).rejects.toMatchObject({ message: expect.stringContaining('wrote to it first'), extensions: { code: 'NOT_ALLOWED' } });
    expect(await log()).toEqual([]);
  });

  it('stops at the account’s daily limit, which what was sent by hand does not count to', async () => {
    await settings({ account_daily_limit: 1 });
    const ig = await account();
    const [a, b] = [await follower(ig), await follower(ig)];
    await wrote(a);
    await recordByHand({ follower_id: idOf(b), text: 'By hand' }, USER);
    await messageFollower({ follower_id: idOf(a), text: 'One' }, USER);
    await expect(messageFollower({ follower_id: idOf(a), text: 'Two' }, USER)).rejects.toEqual(refusal('LIMIT_REACHED'));
    expect(sendPageMessage).toHaveBeenCalledTimes(1);
  });
});

describe('a message sent by hand', () => {
  it('is recorded and counted, and nothing is sent', async () => {
    const person = await follower(await account());
    const answer = await socialFollowerResolvers.Mutation.recordSocialFollowerMessage(undefined, { input: { follower_id: idOf(person), text: 'Hi {name}' } }, makeContext({ roles: ['MARKETING_EDITOR'] }));
    expect(answer).toMatchObject({ message: { way: 'BY_HAND', status: 'SENT', text: 'Hi Asha' }, follower: { messages_sent: 1 } });
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it.each<[string, string, string]>([
    ['nothing in it', '  ', 'BAD_USER_INPUT'],
    ['a blank left', 'On [day]', 'BAD_USER_INPUT'],
    ['more than the log keeps', 'x'.repeat(10_001), 'BAD_USER_INPUT'],
  ])('is refused with %s', async (_what, text, code) => {
    const person = await follower(await account());
    await expect(recordByHand({ follower_id: idOf(person), text }, USER)).rejects.toEqual(refusal(code));
    expect(await log()).toEqual([]);
  });

  it('is refused for somebody who is not to be messaged at all', async () => {
    const person = await follower(await account(), { do_not_message: true });
    await expect(recordByHand({ follower_id: idOf(person), text: 'Hi' }, USER)).rejects.toEqual(refusal('NOT_ALLOWED'));
  });
});

describe('“Do not message”', () => {
  it('is put on and taken off, by anyone who works the DMs', async () => {
    const ig = await account();
    const people = [await follower(ig), await follower(ig)];
    const ctx = makeContext({ roles: ['MARKETING_EDITOR'] });
    await expect(socialFollowerResolvers.Mutation.setSocialFollowersDoNotMessage(undefined, { ids: people.map(idOf), value: true }, ctx)).resolves.toBe(2);
    await expect(setDoNotMessage({ ids: people.map(idOf), value: true }, USER)).resolves.toBe(0);
    await expect(setDoNotMessage({ ids: [idOf(people[0])], value: false }, USER)).resolves.toBe(1);
    expect((await SocialFollowerModel.find().sort({ _id: 1 }).lean()).map((row) => [row.do_not_message, row.do_not_message_by !== ''])).toEqual([
      [false, false],
      [true, true],
    ]);
  });

  it.each<[string, string[]]>([
    ['nobody', []],
    ['too many', Array.from({ length: DO_NOT_MESSAGE_MAX + 1 }, () => new Types.ObjectId().toHexString())],
    ['an id that is none', ['nope']],
  ])('is refused for %s', async (_who, ids) => {
    await expect(setDoNotMessage({ ids, value: true }, USER)).rejects.toEqual(refusal('BAD_USER_INPUT'));
  });
});

describe('one message to several', () => {
  const send = (people: SocialFollowerDoc[], over: Record<string, unknown> = {}) => queueBulk({ follower_ids: people.map(idOf), text: 'Hi {name}, see you Sunday', ...over }, USER);

  it('says who it reaches and who it leaves out and why, before anything is queued', async () => {
    const ig = await account();
    const ready = await follower(ig);
    await wrote(ready);
    const silent = [await follower(ig), await follower(ig)];
    const recent = await follower(ig, { last_messaged_at: new Date(Date.now() - DAY) });
    await wrote(recent);
    await expect(previewBulk([ready, ...silent, recent].map(idOf))).resolves.toEqual({
      chosen: 4,
      sendable: 1,
      left_out: [
        { reason: 'NEVER_WROTE', count: 2 },
        { reason: 'TOO_SOON', count: 1 },
      ],
    });
    expect(await log()).toEqual([]);
  });

  it('is queued a gap apart on each account, and goes one by one as an automated message of whoever pressed Send', async () => {
    await settings({ bulk_gap_seconds: 60 });
    const [ig, x] = [await account(), await xAccount()];
    const people = [await follower(ig), await follower(ig, { name: '', username: 'mia' }), await follower(x)];
    for (const person of people) await wrote(person);
    const before = Date.now();
    const queued = await socialFollowerResolvers.Mutation.queueSocialFollowerMessages(undefined, { input: { follower_ids: people.map(idOf), text: 'Hi {name}' } }, makeContext({ roles: ['MARKETING_MANAGER'] }));
    expect(queued).toMatchObject({ batch_id: expect.any(String), chosen: 3, sendable: 3, left_out: [] });
    const rows = await log();
    expect(rows.map((row) => [row.text, row.status, row.way, Math.round((row.due_at.getTime() - before) / 60_000)])).toEqual([
      ['Hi Asha', 'QUEUED', 'BULK', 1],
      ['Hi @mia', 'QUEUED', 'BULK', 2],
      ['Hi Asha', 'QUEUED', 'BULK', 1],
    ]);
    // Nothing is due yet; then one message an account a pass.
    await expect(runDueFollowerMessages()).resolves.toBe(0);
    await expect(runDueFollowerMessages(LATER())).resolves.toBe(2);
    await expect(runDueFollowerMessages(LATER())).resolves.toBe(1);
    await expect(runDueFollowerMessages(LATER())).resolves.toBe(0);
    expect((await log()).map((row) => row.status)).toEqual(['SENT', 'SENT', 'SENT']);
    expect(await SocialMessageModel.countDocuments({ automation_rule_id: `FOLLOWERS:${queued.batch_id}`, status: 'SENT' })).toBe(3);
    // A second send starts after what the account still has queued.
    const next = await follower(ig);
    await wrote(next);
    await send([next]);
    const more = await follower(ig);
    await wrote(more);
    await send([more]);
    const [first, second] = (await log()).slice(-2);
    expect(second.due_at.getTime() - first.due_at.getTime()).toBe(60_000);
  });

  it('queues one message a person, however often Send is pressed', async () => {
    const ig = await account();
    const person = await follower(ig);
    await wrote(person);
    const pressed = await Promise.allSettled([send([person]), send([person])]);
    expect(await SocialFollowerMessageModel.countDocuments({ status: 'QUEUED' })).toBe(1);
    expect(pressed.some((one) => one.status === 'fulfilled')).toBe(true);
    await expect(previewBulk([idOf(person)])).resolves.toMatchObject({ sendable: 0, left_out: [{ reason: 'ALREADY_QUEUED', count: 1 }] });
  });

  it.each<[string, Record<string, unknown>, Record<string, unknown>, string]>([
    ['it is off', { bulk_enabled: false }, {}, 'NOT_ALLOWED'],
    ['there are more than the setting allows', { bulk_max: 1 }, {}, 'BAD_USER_INPUT'],
    ['a blank is left', {}, { text: 'On [day]' }, 'BAD_USER_INPUT'],
    ['it does not fit a network', {}, { text: 'x'.repeat(1001) }, 'BAD_USER_INPUT'],
    ['nobody is chosen', {}, { follower_ids: [] }, 'BAD_USER_INPUT'],
    ['one of them is none', {}, { follower_ids: ['nope'] }, 'BAD_USER_INPUT'],
  ])('is refused when %s, and nothing is queued', async (_why, set, over, code) => {
    await settings(set);
    const ig = await account();
    const people = [await follower(ig), await follower(ig)];
    for (const person of people) await wrote(person);
    await expect(send(people, over)).rejects.toEqual(refusal(code));
    expect(await log()).toEqual([]);
  });

  it('is refused when it would reach nobody', async () => {
    await expect(send([await follower(await account())])).rejects.toThrow('None of these followers can be in one send now.');
  });

  it('leaves out, when its turn comes, whoever may not be messaged any more', async () => {
    const ig = await account();
    const people = [await follower(ig), await follower(ig), await follower(ig), await follower(ig)];
    const chats = [];
    for (const person of people) chats.push(await wrote(person));
    await send(people);
    await SocialConversationModel.updateOne({ _id: chats[0]._id }, { $set: { opted_out: true } });
    await SocialFollowerModel.updateOne({ _id: people[1]._id }, { $set: { do_not_message: true } });
    await SocialFollowerModel.deleteOne({ _id: people[2]._id });
    await SocialFollowerModel.updateOne({ _id: people[3]._id }, { $set: { last_messaged_at: new Date() } });
    for (let pass = 0; pass < 4; pass += 1) await runDueFollowerMessages(LATER());
    expect((await log()).map((row) => [row.status, row.reason])).toEqual([
      ['SKIPPED', 'OPTED_OUT'],
      ['SKIPPED', 'DO_NOT_MESSAGE'],
      ['SKIPPED', 'LEFT'],
      ['SKIPPED', 'TOO_SOON'],
    ]);
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('keeps the network’s refusal of one and goes on with the rest', async () => {
    const ig = await account();
    const people = [await follower(ig), await follower(ig)];
    for (const person of people) await wrote(person);
    await send(people);
    m(sendPageMessage).mockRejectedValueOnce(new SocialApiError('Facebook', 400, 'unavailable', false, { code: 551 }));
    await runDueFollowerMessages(LATER());
    await runDueFollowerMessages(LATER());
    expect((await log()).map((row) => [row.status, row.reason])).toEqual([
      ['FAILED', 'REFUSED'],
      ['SENT', null],
    ]);
  });

  it('waits for its hours and for the daily limit, and is left out after a day of it', async () => {
    const person = await follower(await account());
    await wrote(person);
    await send([person]);
    // A minute of the day that is never now.
    const nowHour = new Date(LATER()).getUTCHours();
    const hour = (offset: number) => `${String((nowHour + offset) % 24).padStart(2, '0')}:30`;
    await settings({ bulk_schedule: 'BETWEEN', bulk_from: hour(12), bulk_to: hour(13) });
    const at = LATER();
    await expect(runDueFollowerMessages(at)).resolves.toBe(0);
    expect(await log()).toEqual([expect.objectContaining({ status: 'QUEUED', started_at: null, due_at: new Date(at + 10 * 60_000) })]);
    await settings({ account_daily_limit: 1 });
    await SocialFollowerMessageModel.create({ follower_id: 'x', account_id: person.account_id, platform: 'INSTAGRAM', text: 'Hi', way: 'DIRECT', status: 'SENT', by_user_id: 'u', due_at: new Date(), started_at: new Date(at) });
    await expect(runDueFollowerMessages(at + HOUR)).resolves.toBe(0);
    expect((await log())[0].status).toBe('QUEUED');
    // Late, and over the limit still: it answered something that is old by now.
    await SocialFollowerMessageModel.updateOne({ way: 'DIRECT' }, { $set: { started_at: new Date(at + 2 * DAY) } });
    await expect(runDueFollowerMessages(at + 2 * DAY)).resolves.toBe(0);
    expect((await log())[0]).toMatchObject({ status: 'SKIPPED', reason: 'DAILY_LIMIT' });
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('is left out when sending to several is switched off meanwhile', async () => {
    const person = await follower(await account());
    await wrote(person);
    await send([person]);
    await settings({ bulk_enabled: false });
    await runDueFollowerMessages(LATER());
    expect(await log()).toEqual([expect.objectContaining({ status: 'SKIPPED', reason: 'SWITCHED_OFF' })]);
  });

  it('never sends again what was going out when the server stopped', async () => {
    const person = await follower(await account());
    await wrote(person);
    await send([person]);
    await SocialFollowerMessageModel.updateOne({}, { $set: { status: 'SENDING', started_at: new Date(Date.now() - HOUR) } });
    await runDueFollowerMessages();
    expect(await log()).toEqual([expect.objectContaining({ status: 'FAILED', reason: 'INTERRUPTED' })]);
    expect(sendPageMessage).not.toHaveBeenCalled();
  });

  it('closes a message that broke on the way, and does not let it stop the others', async () => {
    const [ig, x] = [await account(), await xAccount()];
    const people = [await follower(ig), await follower(x)];
    for (const person of people) await wrote(person);
    await send(people);
    const broken = jest.spyOn(SocialFollowerModel, 'findById').mockImplementationOnce(() => {
      throw new Error('connection lost');
    });
    await expect(runDueFollowerMessages(LATER())).resolves.toBe(1);
    broken.mockRestore();
    expect((await log()).map((row) => row.status).sort()).toEqual(['FAILED', 'SENT']);
  });

  it('is stopped by anyone who works the DMs, and what went stays sent', async () => {
    const ig = await account();
    const people = [await follower(ig), await follower(ig)];
    for (const person of people) await wrote(person);
    const { batch_id: batch } = await send(people);
    await runDueFollowerMessages(LATER());
    await expect(socialFollowerResolvers.Mutation.cancelSocialFollowerMessages(undefined, { batch_id: batch }, makeContext({ roles: ['MARKETING_EDITOR'] }))).resolves.toBe(1);
    expect((await log()).map((row) => row.status)).toEqual(['SENT', 'CANCELLED']);
    await expect(runDueFollowerMessages(LATER())).resolves.toBe(0);
    await expect(cancelBulk(' ', USER)).rejects.toEqual(refusal('BAD_USER_INPUT'));
  });
});

describe('the message log', () => {
  it('lists every message with who it was to and why one did not go, by batch and by follower', async () => {
    const ig = await account();
    const people = [await follower(ig), await follower(ig)];
    for (const person of people) await wrote(person);
    await messageFollower({ follower_id: idOf(people[0]), text: 'Direct' }, USER);
    const { batch_id: batch } = await queueBulk({ follower_ids: [idOf(people[1])], text: 'Bulk' }, USER);
    const all = await followerMessagesTable({ sort_by: 'created_at', sort_dir: 'asc' });
    expect(all.rows.map((row) => [row.text, row.way, row.status, row.batch_id, row.username])).toEqual([
      ['Direct', 'DIRECT', 'SENT', null, people[0].username],
      ['Bulk', 'BULK', 'QUEUED', batch, people[1].username],
    ]);
    expect((await followerMessagesTable({ filters: [{ field: 'batch_id', op: 'eq', value: batch }] })).total).toBe(1);
    expect((await followerMessagesTable({ filters: [{ field: 'follower_id', op: 'eq', value: idOf(people[0]) }] })).total).toBe(1);
    expect((await followerMessagesTable({ search: 'direct' })).total).toBe(1);
  });
});
