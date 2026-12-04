import * as gateway from '@modules/crm/whatsapp/whatsapp.gateway';
import { WaCommunityModel, WaGroupModel } from '@modules/crm/whatsapp/whatsapp.model';
import { WaLeadMessageModel } from '@modules/crm/whatsapp/whatsapp.model.ops';
import * as registry from '../../capabilities/registry';
import { chatHistory, type HistoryInput } from '../../openwa.history';
import { OpenWaEventModel } from '../../openwa.model';
import { getOpenWaSettings, type OpenWaSettings } from '../../openwa.settings';
import { linkOpenWaAccount, startFakeOpenWa, stopFakeOpenWa, type FakeAnswer, type FakeOpenWa } from '../fakeOpenWa';

/** The messages of any chat, live or cached, with where they came from and how complete they are. */
const PERSON = '919811112222';
const PERSON_JID = `${PERSON}@c.us`;
const GROUP = '120363@g.us';
const LIVE = (jid: string) => `/sessions/s1/messages/${jid}/history`;
const STORE = '/sessions/s1/messages';
const AT = (minute: number) => Date.parse(`2026-11-20T10:${String(minute).padStart(2, '0')}:00Z`) / 1000;
const ISO = (minute: number) => new Date(AT(minute) * 1000).toISOString();
let fake: FakeOpenWa;
let defaults: OpenWaSettings;

const history = (input: Partial<HistoryInput> = {}, over: { settings?: Partial<OpenWaSettings>; groupsOnly?: boolean } = {}) =>
  chatHistory({ input: { chat_id: PERSON, ...input }, settings: { ...defaults, ...over.settings }, groupsOnly: over.groupsOnly ?? false });
const live = (rows: unknown[] | FakeAnswer, jid = PERSON_JID) => fake.on('GET', LIVE(jid), Array.isArray(rows) ? { json: rows } : rows);
const store = (answer: FakeAnswer) => fake.on('GET', STORE, answer);
const storeCalls = () => fake.calls.filter((call) => call.path === STORE);
const liveRow = (id: string, minute: number, extra: Record<string, unknown> = {}) => ({ id, chatId: PERSON_JID, from: PERSON_JID, body: id, type: 'chat', timestamp: AT(minute), ...extra });
const storeRow = (id: string, minute: number) => ({ waMessageId: id, chatId: PERSON_JID, direction: 'incoming', from: PERSON_JID, body: id, timestamp: AT(minute) * 1000 });
const crmRow = (text: string, minute: number, extra: Record<string, unknown> = {}) => ({
  connection_key: 'default',
  phone: PERSON,
  chat_jid: PERSON_JID,
  direction: 'IN',
  status: 'RECEIVED',
  text,
  gateway_message_id: text,
  sent_at: new Date(AT(minute) * 1000),
  ...extra,
});

beforeEach(async () => {
  fake = startFakeOpenWa();
  defaults = await getOpenWaSettings();
  await linkOpenWaAccount();
});
afterEach(() => {
  stopFakeOpenWa();
  jest.restoreAllMocks();
});

describe('requests that stop before the gateway', () => {
  it('refuses a value that names no chat, and a non-group id for the group tool', async () => {
    expect((await history({ chat_id: 'nobody' })).evidence).toMatchObject({ error: { code: 'INVALID_INPUT' }, capability: { op: 'MessageController_getChatHistory' } });
    const notGroup = await history({}, { groupsOnly: true });
    expect(notGroup.evidence.error?.message).toMatch(/^chat_id must be a group id \(…@g\.us\)\./);
    expect(notGroup).toMatchObject({ chat: null, messages: [], live_read_at: null, cache_newest_at: null });
    expect(fake.calls).toEqual([]);
  });

  it('refuses a chat closed to OpenWA, naming it in the scope', async () => {
    const answer = await history({ chat_id: GROUP }, { settings: { blocked_chats: [GROUP] }, groupsOnly: true });
    expect(answer.evidence).toMatchObject({
      error: { code: 'CHAT_NOT_ALLOWED' },
      scope: { account_id: null, account_phone: null, chat_id: GROUP, chat_kind: 'GROUP' },
    });
  });

  it('refuses when the account cannot be used', async () => {
    expect((await history({ account_id: 'ghost' })).evidence.error?.code).toBe('ACCOUNT_NOT_FOUND');
    expect((await history({}, { settings: { blocked_accounts: ['default'] } })).evidence.error?.code).toBe('ACCOUNT_NOT_FOUND');
  });

  it('says the gateway is not set up when its settings cannot be read', async () => {
    jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error('unreadable'));
    expect((await history()).evidence).toMatchObject({ error: { code: 'GATEWAY_UNREACHABLE', message: 'unreadable' }, scope: { account_id: 'default', chat_id: PERSON_JID } });
    jest.spyOn(gateway, 'gatewayClient').mockRejectedValueOnce(new Error(''));
    expect((await history()).evidence.error?.message).toBe('The WhatsApp gateway is not set up.');
  });
});

describe('LIVE', () => {
  it('reads WhatsApp Web now, newest first, with no media inlined', async () => {
    live([liveRow('m1', 1), liveRow('m3', 3), liveRow('m2', 2)]);
    const answer = await history({ mode: 'LIVE' });
    expect(fake.callsTo('GET', '/history')[0].query).toEqual({ limit: '50', includeMedia: 'false' });
    expect(answer.messages.map((m) => m.id)).toEqual(['m3', 'm2', 'm1']);
    expect(answer.evidence).toMatchObject({
      status: 'OK',
      verification: 'VERIFIED',
      source: 'OPENWA_LIVE',
      live: true,
      evidence_ids: ['m3', 'm2', 'm1'],
      page: { limit: 50, offset: null, returned: 3, has_more: false, complete: true },
      scope: { account_id: 'default', account_phone: '918791234693', chat_id: PERSON_JID, chat_kind: 'PERSON' },
    });
    expect(answer.evidence.reasons[0]).toMatch(/^Every message WhatsApp Web holds/);
    expect(answer.evidence.reasons[1]).toMatch(/^Reactions and delivery status come from events/);
    expect(answer.live_read_at).not.toBeNull();
    expect(answer.cache_newest_at).toBeNull();
    expect(answer.chat).toEqual({ jid: PERSON_JID, kind: 'PERSON', name: null, is_community: false, community_jid: null, description: null, participants_count: null });
    expect(storeCalls()).toEqual([]);
  });

  it('reads deep past a hundred, and says more may exist when the limit is reached', async () => {
    live([liveRow('m1', 1), liveRow('m2', 2)]);
    await history({ mode: 'LIVE', limit: 101 });
    expect(fake.callsTo('GET', '/history')[0].query).toEqual({ limit: '101', includeMedia: 'false', deep: 'true' });
    const full = await history({ mode: 'LIVE', limit: 2 });
    expect(full.evidence).toMatchObject({ verification: 'PARTIALLY_VERIFIED', page: { has_more: true, complete: false } });
    expect(full.evidence.reasons[0]).toMatch(/^More messages may exist; raise limit/);
  });

  it('keeps only messages in the window; one without a time only when there is no window', async () => {
    live([liveRow('early', 1), liveRow('inside', 5), liveRow('late', 9), liveRow('timeless', 0, { timestamp: null })]);
    const windowed = await history({ mode: 'LIVE', since: ISO(3), until: ISO(9) });
    expect(windowed.messages.map((m) => m.id)).toEqual(['inside']);
    expect((await history({ mode: 'LIVE', since: 'not a date' })).messages.map((m) => m.id)).toEqual(['late', 'inside', 'early', 'timeless']);
  });

  it('puts messages without a time after those with one, keeping their order among themselves', async () => {
    live([liveRow('t1', 0, { timestamp: null }), liveRow('dated', 4), liveRow('t2', 0, { timestamp: 'never' })]);
    expect((await history({ mode: 'LIVE' })).messages.map((m) => m.id)).toEqual(['dated', 't1', 't2']);
  });

  it('answers a live read that holds nothing as NO_DATA, and a non-list answer as nothing', async () => {
    live({ json: { message: 'odd' } });
    expect((await history({ mode: 'LIVE' })).evidence.verification).toBe('NO_DATA');
  });

  it('is UNSUPPORTED on Baileys, without reading anything', async () => {
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'baileys' } });
    const answer = await history({ mode: 'LIVE' });
    expect(answer.evidence).toMatchObject({ verification: 'UNSUPPORTED', error: { code: 'ENGINE_UNSUPPORTED' } });
    expect(answer.evidence.reasons).toEqual([
      'The history of this chat could not be read; nothing is known about its messages from this request.',
      'Live history needs the whatsapp-web.js engine; the gateway runs baileys.',
    ]);
    expect(fake.callsTo('GET', '/history')).toEqual([]);
  });

  it('is UNSUPPORTED when the gateway answers 501, and a gateway error otherwise — never empty', async () => {
    live({ status: 501, json: { message: 'Not on this engine' } });
    expect((await history({ mode: 'LIVE' })).evidence.error?.code).toBe('ENGINE_UNSUPPORTED');
    live({ status: 500, json: { message: 'boom' } });
    const failed = await history({ mode: 'LIVE' });
    expect(failed.evidence).toMatchObject({ verification: 'UNVERIFIED', error: { code: 'GATEWAY_ERROR' } });
    expect(failed.evidence.reasons[1]).toBe('Live: The gateway could not answer (HTTP 500). The gateway said: boom');
  });

  it('says why when the gateway cannot be reached, with or without words', async () => {
    live({ networkError: true });
    expect((await history({ mode: 'LIVE' })).evidence.reasons[1]).toBe('Live: The WhatsApp gateway could not be reached.');
    live({ throws: new Error('') });
    expect((await history({ mode: 'LIVE' })).evidence.reasons[1]).toBe('Live: the gateway could not be reached.');
  });
});

describe('CACHED', () => {
  it('reads the gateway’s store in the window, never the live chat', async () => {
    store({ json: { messages: [storeRow('s1', 4), storeRow('s2', 6)], total: 2 } });
    const answer = await history({ mode: 'CACHED', since: ISO(1), until: ISO(9) });
    expect(storeCalls()[0].query).toEqual({
      chatId: PERSON_JID,
      limit: '50',
      orderBy: 'timestamp',
      inlineMedia: 'false',
      since: String(AT(1) * 1000),
      until: String(AT(9) * 1000),
    });
    expect(answer.messages.map((m) => m.id)).toEqual(['s2', 's1']);
    expect(answer.evidence).toMatchObject({ verification: 'VERIFIED', source: 'OPENWA_STORE', live: false, page: { has_more: false } });
    expect(answer.evidence.reasons[0]).toBe('Every stored message in range was returned.');
    expect(answer.cache_newest_at).toBe(ISO(6));
    expect(answer.live_read_at).toBeNull();
    expect(fake.callsTo('GET', '/history')).toEqual([]);
  });

  it('says how many are stored when more exist than were returned', async () => {
    store({ json: { messages: [storeRow('s1', 4)], total: 9 } });
    const answer = await history({ mode: 'CACHED' });
    expect(answer.evidence).toMatchObject({ verification: 'PARTIALLY_VERIFIED', page: { has_more: true, complete: false } });
    expect(answer.evidence.reasons[0]).toBe('9 stored; 1 returned.');
  });

  it('answers a store that holds nothing in range as a verified empty answer', async () => {
    store({ json: { messages: [], total: 0 } });
    expect((await history({ mode: 'CACHED' })).evidence).toMatchObject({ status: 'OK', verification: 'NO_DATA', source: 'OPENWA_STORE' });
  });

  it('reads an odd store answer as holding nothing, without a total', async () => {
    store({ json: { messages: 'none', total: 'many' } });
    expect((await history({ mode: 'CACHED' })).evidence).toMatchObject({ verification: 'NO_DATA', page: { has_more: false } });
    store({ status: 204 });
    expect((await history({ mode: 'CACHED' })).evidence.verification).toBe('NO_DATA');
  });

  it('falls back to the CRM’s own copy of a person’s direct chat, not their group posts', async () => {
    store({ status: 500, json: { message: 'down' } });
    await WaLeadMessageModel.create([crmRow('direct', 2), crmRow('in a group', 3, { group_jid: GROUP, chat_jid: GROUP })]);
    const answer = await history({ mode: 'CACHED' });
    expect(answer.messages.map((m) => m.text)).toEqual(['direct']);
    expect(answer.evidence).toMatchObject({ verification: 'PARTIALLY_VERIFIED', source: 'DUNCIT_CACHE' });
    expect(answer.evidence.reasons[0]).toBe('Gateway store: The gateway could not answer (HTTP 500). The gateway said: down');
    expect(answer.evidence.reasons[1]).toMatch(/^Every cached message in range was returned/);
  });

  it('reads a group’s CRM copy by the group, and a privacy id’s by its chat, in the window', async () => {
    store({ networkError: true });
    await WaLeadMessageModel.create([
      crmRow('g-old', 1, { group_jid: GROUP, chat_jid: GROUP, gateway_message_id: 'g1' }),
      crmRow('g-new', 5, { group_jid: GROUP, chat_jid: GROUP, gateway_message_id: 'g2' }),
      crmRow('lid', 5, { chat_jid: '98765@lid', gateway_message_id: 'l1' }),
    ]);
    expect((await history({ chat_id: GROUP, mode: 'CACHED', since: ISO(3), until: ISO(9) })).messages.map((m) => m.text)).toEqual(['g-new']);
    expect((await history({ chat_id: '98765@lid', mode: 'CACHED' })).messages.map((m) => m.text)).toEqual(['lid']);
  });

  it('is UNVERIFIED with every reason when neither the store nor the CRM can answer — never NO_DATA', async () => {
    store({ throws: new Error('') });
    const answer = await history({ mode: 'CACHED' });
    expect(answer.evidence).toMatchObject({ status: 'ERROR', verification: 'UNVERIFIED', error: { code: 'GATEWAY_ERROR' } });
    expect(answer.evidence.reasons).toEqual([
      'The history of this chat could not be read; nothing is known about its messages from this request.',
      'Gateway store: the gateway could not be reached.',
    ]);
    expect(answer.chat).toMatchObject({ jid: PERSON_JID });
  });
});

describe('AUTO', () => {
  it('reads live first and stops there when it answers', async () => {
    live([liveRow('m1', 1)]);
    expect((await history()).evidence.source).toBe('OPENWA_LIVE');
    expect(storeCalls()).toEqual([]);
  });

  it('falls back to the store when live fails, and says so', async () => {
    live({ status: 503, json: { message: 'restarting' } });
    store({ json: { messages: [storeRow('s1', 4)], total: 1 } });
    const answer = await history();
    expect(answer.evidence).toMatchObject({ verification: 'PARTIALLY_VERIFIED', source: 'OPENWA_STORE' });
    expect(answer.evidence.reasons[0]).toMatch(/^Live: The gateway could not answer \(HTTP 503\)/);
  });

  it('is UNVERIFIED, not NO_DATA, when live failed and the store holds nothing', async () => {
    live({ status: 500 });
    store({ json: { messages: [], total: 0 } });
    expect((await history()).evidence).toMatchObject({ status: 'OK', verification: 'UNVERIFIED' });
  });

  it('is a gateway error, not UNSUPPORTED, when the engine cannot read live and the cache is empty too', async () => {
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'baileys' } });
    store({ status: 500 });
    expect((await history()).evidence.error?.code).toBe('GATEWAY_ERROR');
  });
});

describe('group details', () => {
  it('reads the group live: name, community, description and participants', async () => {
    live([], GROUP);
    fake.on('GET', `/sessions/s1/groups/${GROUP}`, { json: { name: 'Runners', linkedParentJID: '999@g.us', description: 'd'.repeat(1_200), participants: [{}, {}, {}] } });
    await WaCommunityModel.create({ community_jid: GROUP });
    const answer = await history({ chat_id: GROUP, mode: 'LIVE' }, { groupsOnly: true });
    expect(answer.chat).toEqual({ jid: GROUP, kind: 'GROUP', name: 'Runners', is_community: true, community_jid: '999@g.us', description: 'd'.repeat(1_000), participants_count: 3 });
  });

  it('uses the stored copy when WhatsApp cannot say', async () => {
    live([], GROUP);
    fake.on('GET', `/sessions/s1/groups/${GROUP}`, { status: 500 });
    await WaGroupModel.create({ group_jid: GROUP, name: 'Stored', community_jid: '888@g.us', members_count: 40, description: 'Kept' });
    expect((await history({ chat_id: GROUP, mode: 'LIVE' })).chat).toEqual({
      jid: GROUP,
      kind: 'GROUP',
      name: 'Stored',
      is_community: false,
      community_jid: '888@g.us',
      description: 'Kept',
      participants_count: 40,
    });
  });

  it('knows nothing of a group neither WhatsApp nor the CRM holds, even when the live read fails outright', async () => {
    live([], GROUP);
    fake.on('GET', `/sessions/s1/groups/${GROUP}`, { networkError: true });
    expect((await history({ chat_id: GROUP, mode: 'LIVE' })).chat).toEqual({
      jid: GROUP,
      kind: 'GROUP',
      name: null,
      is_community: false,
      community_jid: null,
      description: null,
      participants_count: null,
    });
  });

  it('takes the live fields WhatsApp gives and the stored ones for the rest', async () => {
    live([], GROUP);
    fake.on('GET', `/sessions/s1/groups/${GROUP}`, { json: { name: '', description: '', participants: 'hidden' } });
    await WaGroupModel.create({ group_jid: GROUP, name: 'Stored' });
    expect((await history({ chat_id: GROUP, mode: 'LIVE' })).chat).toMatchObject({ name: 'Stored', description: '', participants_count: 0, community_jid: null });
  });
});

describe('reactions and delivery status from stored events', () => {
  const event = (key: string, name: string, messageId: string | null, data: unknown, minute: number) => ({
    idempotency_key: key,
    event: name,
    session_id: 's1',
    message_id: messageId,
    occurred_at: new Date(AT(minute) * 1000),
    data_json: typeof data === 'string' ? data : JSON.stringify(data),
  });

  beforeAll(() => OpenWaEventModel.createIndexes());

  it('joins each message’s latest reactions and status, in the order they happened', async () => {
    live([liveRow('m1', 1), liveRow('m2', 2), liveRow('', 3)]);
    await OpenWaEventModel.create([
      event('e1', 'message.reaction', 'm1', { senderId: 'a@c.us', reaction: 'x' }, 10),
      event('e2', 'message.reaction', 'm1', { senderId: 'b@c.us', reaction: 'y' }, 11),
      event('e3', 'message.reaction', 'm1', { senderId: 'a@c.us', reaction: '' }, 12),
      event('e4', 'message.reaction', 'm1', { reaction: 'z' }, 13),
      event('e5', 'message.ack', 'm1', { status: 'delivered' }, 14),
      event('e6', 'message.receipt', 'm1', { status: 'read' }, 15),
      event('e7', 'message.ack', 'm1', { status: 3 }, 16),
      event('e8', 'message.reaction', 'm2', { reactions: { 'c@c.us': 'p', 'd@c.us': '', 'e@c.us': 5 } }, 10),
      event('e9', 'message.reaction', 'm2', 'not json', 11),
      event('e10', 'message.ack', 'm2', '7', 12),
      event('e11', 'message.edited', 'm2', { status: 'edited' }, 13),
    ]);
    const answer = await history({ mode: 'LIVE' });
    const byId = Object.fromEntries(answer.messages.map((m) => [m.id, { reactions: m.reactions, status: m.delivery_status }]));
    expect(byId).toEqual({
      m1: { reactions: [{ emoji: 'y', sender_id: 'b@c.us' }], status: 'read' },
      m2: { reactions: [{ emoji: 'p', sender_id: 'c@c.us' }], status: null },
      '': { reactions: [], status: null },
    });
    expect(answer.evidence.evidence_ids).toEqual(['m2', 'm1']);
  });

  it('reads no events for messages that have no id', async () => {
    live([liveRow('', 1)]);
    const find = jest.spyOn(OpenWaEventModel, 'find');
    expect((await history({ mode: 'LIVE' })).messages).toHaveLength(1);
    expect(find).not.toHaveBeenCalled();
  });

  it('keeps an event that names no message out of every message', async () => {
    live([liveRow('m1', 1)]);
    await OpenWaEventModel.create(event('e1', 'message.reaction', null, { senderId: 'a@c.us', reaction: 'x' }, 11));
    const [message] = (await history({ mode: 'LIVE' })).messages;
    expect(message).toMatchObject({ delivery_status: null, reactions: [] });
  });
});

describe('limits and the registry', () => {
  it('holds the limit between one and five hundred, whole', async () => {
    live([]);
    await history({ mode: 'LIVE', limit: 0 });
    await history({ mode: 'LIVE', limit: 9_999 });
    await history({ mode: 'LIVE', limit: 2.7 });
    expect(fake.callsTo('GET', '/history').map((call) => call.query.limit)).toEqual(['1', '500', '2']);
  });

  it('still answers, with no capability named and no engine check, if the registry lost the history operation', async () => {
    jest.spyOn(registry, 'capabilityByOp').mockReturnValue(undefined);
    fake.on('GET', '/infra/engines/current', { json: { engineType: 'baileys' } });
    live([liveRow('m1', 1)]);
    const answer = await history({ mode: 'LIVE' });
    expect(answer.evidence).toMatchObject({ status: 'OK', capability: null, source: 'OPENWA_LIVE' });
  });
});
