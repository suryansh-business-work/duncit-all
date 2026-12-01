import { sends, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { WaConnectionModel, WaContactModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaGatewayLogModel, WaLeadMessageModel, WaRecipientModel, WaSafetyModel } from '../../whatsapp.model.ops';
import { isOptOut, messageKind, syncNewMessages, toDate } from '../../whatsapp.ingest';
import { checkContent, deliver, personalise, requirePhone, waMessages } from '../../whatsapp.messages';
import { whatsappService } from '../../whatsapp.service';
import { Types } from 'mongoose';

/** Sending from the linked number, reading chats back, and what a reply changes. */
let gw: FakeGateway;
const PHONE = '919811112222';
const JID = `${PHONE}@c.us`;
const me = { id: new Types.ObjectId().toString(), name: 'Agent' };
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
const text = (body: string) => ({ phone: PHONE, kind: 'TEXT', text: body });
const lead = (extra: Record<string, unknown> = {}) => WaUserLeadModel.create({ connection_key: 'default', phone: PHONE, name: 'Asha Rao', ...extra });
const savedLead = () => WaUserLeadModel.findOne({ phone: PHONE }).lean();

beforeEach(async () => {
  gw = await startFakeGateway();
  await WaLeadMessageModel.createIndexes();
});
afterEach(stopFakeGateway);

describe('sending', () => {
  it('sends a personalised text and records it on the lead', async () => {
    await lead({ source_groups: [{ jid: 'g', name: 'Runners' }] });

    const message = await waMessages.send(text('Hi {{first_name|there}}, from {{group}}'), me);

    expect(sends(gw)[0]).toMatchObject({ body: { chatId: JID, text: 'Hi Asha, from Runners' } });
    expect(message).toMatchObject({ direction: 'OUT', status: 'SENT', text: 'Hi Asha, from Runners', sent_by_name: 'Agent' });
    expect(await savedLead()).toMatchObject({ messages_sent: 1, stage: 'CONTACTED', number_status: 'ON_WHATSAPP', last_message_text: 'Hi Asha, from Runners' });
    expect(await WaLeadMessageModel.findOne().lean()).toMatchObject({ is_first_contact: true, gateway_message_id: expect.stringContaining('true_out') });
  });

  it('sends a file with its caption to the route of its kind', async () => {
    await lead();
    await waMessages.send({ phone: PHONE, kind: 'VIDEO', text: 'Look', media_url: 'https://ik.imagekit.io/duncit/v.mp4', file_name: 'v.mp4', mime_type: 'video/mp4' }, me);

    expect(sends(gw)[0].path).toContain('/messages/send-video');
    expect(sends(gw)[0].body).toEqual({ chatId: JID, url: 'https://ik.imagekit.io/duncit/v.mp4', mimetype: 'video/mp4', filename: 'v.mp4', caption: 'Look' });
  });

  it('records a refused send as failed, with the reason, and logs it', async () => {
    await lead();
    gw.sendError = { status: 409, message: 'Engine is not ready' };

    const message = await waMessages.send(text('Hi'), me);

    expect(message).toMatchObject({ status: 'FAILED', error: expect.stringContaining('Tools › WhatsApp Lead Generator') });
    // What the gateway really said is kept for the Tech team.
    expect(await WaLeadMessageModel.findOne().lean()).toMatchObject({ error: expect.stringContaining('(409): Engine is not ready') });
    expect(await savedLead()).toMatchObject({ messages_sent: 0 });
    expect(await WaGatewayLogModel.findOne().lean()).toMatchObject({ source: 'send', code: 'SESSION_NOT_READY', action: 'RECONNECT' });
    expect(await WaSafetyModel.findOne().lean()).toMatchObject({ consecutive_failures: 1 });
  });

  it('marks a number WhatsApp does not know', async () => {
    await lead();
    gw.sendError = { status: 400, message: 'Recipient is not registered on WhatsApp' };
    await waMessages.send(text('Hi'), me);
    expect(await savedLead()).toMatchObject({ number_status: 'NOT_ON_WHATSAPP' });
  });

  it('refuses to write to a person who asked to stop until they write again', async () => {
    await lead({ opted_out_at: new Date('2026-11-01T00:00:00Z') });
    await expect(waMessages.send(text('Hi'), me)).rejects.toMatchObject(badInput);

    await WaUserLeadModel.updateOne({ phone: PHONE }, { $set: { last_received_at: new Date('2026-11-02T00:00:00Z') } });
    expect(await waMessages.send(text('Hi'), me)).toMatchObject({ status: 'SENT' });
  });

  it('refuses while disconnected and past the daily limit', async () => {
    await WaSafetyModel.create({ connection_key: 'default', daily_limit: 1 });
    await waMessages.send(text('one'), me);
    await expect(waMessages.send(text('two'), me)).rejects.toThrow(/limit/);

    await WaConnectionModel.updateOne({}, { $set: { status: 'DISCONNECTED' } });
    await expect(waMessages.send(text('three'), me)).rejects.toThrow(/Connect/);
    expect(sends(gw)).toHaveLength(1);
  });

  it('keeps one row when the message sync stored the same message first', async () => {
    await lead();
    const real = global.fetch;
    global.fetch = jest.fn(async (url: unknown, init?: RequestInit) => {
      if (String(url).includes('/send-text')) {
        await WaLeadMessageModel.create({ phone: PHONE, chat_jid: JID, direction: 'OUT', status: 'SENT', sent_at: new Date(), gateway_message_id: 'true_race' });
        return new Response(JSON.stringify({ messageId: 'true_race' }), { status: 201 });
      }
      return real(String(url), init);
    }) as typeof fetch;

    await waMessages.send(text('Hi'), me);

    expect(await WaLeadMessageModel.find().lean()).toEqual([expect.objectContaining({ gateway_message_id: 'true_race', sent_by_name: 'Agent' })]);
  });

  it('knows a second message is not a first contact', async () => {
    const conn = await whatsappService.getConnection();
    await deliver(conn, { phone: PHONE, kind: 'TEXT', text: 'a', media_url: null, file_name: null, mime_type: null }, me);
    await deliver(conn, { phone: PHONE, kind: 'TEXT', text: 'b', media_url: null, file_name: null, mime_type: null }, me);
    expect((await WaLeadMessageModel.find().sort({ sent_at: 1, _id: 1 }).lean()).map((m) => m.is_first_contact)).toEqual([true, false]);
  });
});

describe('message content', () => {
  it('refuses what cannot be sent', () => {
    expect(() => checkContent({ kind: 'STICKER' })).toThrow(/kind/);
    expect(() => checkContent({ kind: 'TEXT', text: '  ' })).toThrow(/Write/);
    expect(() => checkContent({ kind: 'TEXT', text: 'x'.repeat(4_097) })).toThrow(/4096/);
    expect(() => checkContent({ kind: 'IMAGE', text: 'x' })).toThrow(/file/);
    expect(() => checkContent({ kind: 'IMAGE', media_url: 'https://a.test/x.jpg', text: 'x'.repeat(1_025) })).toThrow(/1024/);
    expect(() => checkContent({ kind: 'IMAGE', media_url: 'http://a.test/x.jpg' })).toThrow(/https/);
    expect(() => checkContent({ kind: 'IMAGE', media_url: 'https://u:p@a.test/x.jpg' })).toThrow(/https/);
    expect(() => checkContent({ kind: 'IMAGE', media_url: 'nope' })).toThrow(/address/);
    expect(() => requirePhone('12')).toThrow(/phone/);
  });

  it('fills placeholders, falls back, and leaves unknown ones empty', () => {
    const asha = { name: 'Asha Rao', push_name: '', city: 'Lucknow', area: '', source_groups: [] as never };
    expect(personalise('Hi {{name}} of {{city}}{{area| }}', asha)).toBe('Hi Asha Rao of Lucknow');
    expect(personalise('Hi {{name|there}}, {{nope}}ok', null)).toBe('Hi there, ok');
    expect(personalise('{{first_name}}', { ...asha, name: '', push_name: 'Ravi K' })).toBe('Ravi');
  });
});

describe('reading a chat', () => {
  const history = [
    { id: 'in1', from: JID, chatId: JID, body: 'Is the run on?', type: 'text', timestamp: 1_790_000_100, contact: { pushName: 'asha' } },
    { id: 'out1', fromMe: true, to: JID, chatId: JID, body: 'Yes', type: 'text', timestamp: 1_790_000_200 },
    { id: 'in2', from: '22@lid', chatId: '22@lid', body: '', type: 'image', timestamp: 1_790_000_300, media: { mimetype: 'image/jpeg' } },
  ];

  it('stores the whole chat once, under the number it was asked by', async () => {
    await lead();
    gw.history[JID] = history;

    expect(await waMessages.sync(PHONE)).toBe(3);
    expect(await waMessages.sync(PHONE)).toBe(0);

    const page = await waMessages.list(PHONE);
    expect(page).toMatchObject({ total: 3, page: 1 });
    expect(page.items.map((m) => [m.direction, m.kind])).toEqual([['IN', 'IMAGE'], ['OUT', 'TEXT'], ['IN', 'TEXT']]);
    expect(await savedLead()).toMatchObject({ messages_received: 2, messages_sent: 1, has_replied: true, stage: 'REPLIED', push_name: 'asha' });
  });

  it('separates direct chats from group posts and pages them', async () => {
    const base = { phone: PHONE, direction: 'IN', status: 'RECEIVED' };
    await WaLeadMessageModel.create([
      { ...base, chat_jid: JID, text: 'direct', sent_at: new Date(1) },
      { ...base, chat_jid: 'g@g.us', group_jid: 'g@g.us', group_name: 'Runners', text: 'group', sent_at: new Date(2) },
    ]);
    expect((await waMessages.list(PHONE)).items.map((m) => m.text)).toEqual(['direct']);
    expect((await waMessages.list(PHONE, 'GROUPS')).items.map((m) => m.group_name)).toEqual(['Runners']);
    expect((await waMessages.list(PHONE, 'ALL', 2, 1)).items.map((m) => m.text)).toEqual(['direct']);
  });

  it('says why a chat could not be read', async () => {
    const real = global.fetch;
    global.fetch = jest.fn(async (url: unknown, init?: RequestInit) =>
      String(url).includes('/history') ? new Response(JSON.stringify({ message: 'timeout' }), { status: 503 }) : real(String(url), init)
    ) as typeof fetch;
    await expect(waMessages.sync(PHONE)).rejects.toThrow(/timeout/);
    expect(await WaGatewayLogModel.countDocuments({ source: 'messages' })).toBe(1);
  });

  it('hands over the file of a received message, and null once the gateway dropped it', async () => {
    const message = await WaLeadMessageModel.create({ phone: PHONE, chat_jid: JID, direction: 'IN', kind: 'IMAGE', has_media: true, status: 'RECEIVED', sent_at: new Date(), gateway_message_id: 'in9' });
    expect(await waMessages.media(String(message._id))).toEqual({ mime_type: 'image/jpeg', base64: Buffer.from('jpeg-bytes').toString('base64') });

    gw.media = { status: 404, type: 'application/json', bytes: '{"message":"gone"}' };
    expect(await waMessages.media(String(message._id))).toBeNull();
    gw.media = { status: 500, type: 'application/json', bytes: '{"message":"boom"}' };
    await expect(waMessages.media(String(message._id))).rejects.toThrow(/boom/);
    expect(await waMessages.media(new Types.ObjectId().toString())).toBeNull();
  });

  it('reads a profile picture only while connected, and checks a number', async () => {
    gw.picture = 'https://pps.whatsapp.net/x.jpg';
    expect(await waMessages.profilePicture(PHONE)).toBe('https://pps.whatsapp.net/x.jpg');
    const row = await lead();
    gw.onWhatsapp[PHONE] = false;
    expect(await waMessages.checkNumber(String(row._id))).toMatchObject({ number_status: 'NOT_ON_WHATSAPP' });
    expect(await waMessages.checkNumber(new Types.ObjectId().toString())).toBeNull();

    await WaConnectionModel.updateOne({}, { $set: { status: 'ERROR' } });
    expect(await waMessages.profilePicture(PHONE)).toBeNull();
  });
});

describe('new messages on the account', () => {
  const incoming = (id: string, extra: Record<string, unknown> = {}) => ({
    waMessageId: id,
    chatId: JID,
    from: JID,
    body: 'Hello',
    type: 'text',
    direction: 'incoming',
    timestamp: Math.floor(Date.now() / 1000),
    ...extra,
  });

  it('stores replies, updates the lead and its bulk-send row, and moves its cursor', async () => {
    await lead({ stage: 'CONTACTED' });
    const row = await WaRecipientModel.create({ connection_key: 'default', broadcast_id: new Types.ObjectId(), lead_id: new Types.ObjectId(), phone: PHONE, status: 'SENT', sent_at: new Date(Date.now() - 60_000) });
    gw.messages = [incoming('a1'), incoming('a2', { chatId: 'g@g.us', author: JID, chatName: 'Runners', body: 'In group' }), incoming('a3', { chatId: 'g@g.us', direction: 'outgoing' })];

    expect(await syncNewMessages()).toBe(2);
    expect(await syncNewMessages()).toBe(0);

    expect(await savedLead()).toMatchObject({ stage: 'REPLIED', messages_received: 1, group_messages: 1, has_replied: true });
    expect((await WaRecipientModel.findById(row._id).lean())?.replied_at).not.toBeNull();
    expect((await WaSafetyModel.findOne().lean())?.message_cursor).toBeGreaterThan(0);
  });

  it('turns a short opt-out reply into the opt-out flag, and leaves conversation alone', async () => {
    await lead();
    gw.messages = [incoming('b1', { body: 'Please do not stop these, I love them and want more every week' })];
    await syncNewMessages();
    expect((await savedLead())?.do_not_campaign).toBe(false);

    gw.messages = [incoming('b2', { body: 'STOP.' })];
    await syncNewMessages();
    expect(await savedLead()).toMatchObject({ do_not_campaign: true, do_not_campaign_reason: 'STOP.', do_not_campaign_by: 'WHATSAPP' });
    expect((await savedLead())?.opted_out_at).not.toBeNull();
  });

  it('finds the number behind a privacy id that wrote directly', async () => {
    await lead();
    gw.phones['33@lid'] = PHONE;
    gw.messages = [incoming('c1', { chatId: '33@lid', from: '33@lid' })];
    expect(await syncNewMessages()).toBe(1);
    expect(await savedLead()).toMatchObject({ messages_received: 1 });
  });

  it('uses the number a contact already links to a privacy id', async () => {
    await WaContactModel.create({ connection_key: 'default', contact_jid: '44@lid', phone: PHONE });
    gw.messages = [incoming('c2', { chatId: 'g@g.us', author: '44@lid', chatName: 'G' })];
    expect(await syncNewMessages()).toBe(1);
    expect(await WaContactModel.findOne().lean()).toMatchObject({ messages_count: 1 });
  });

  it('moves delivery ticks forward only', async () => {
    await WaLeadMessageModel.create({ phone: PHONE, chat_jid: JID, direction: 'OUT', status: 'READ', sent_at: new Date(), gateway_message_id: 'd1' });
    await WaLeadMessageModel.create({ phone: PHONE, chat_jid: JID, direction: 'OUT', status: 'SENT', sent_at: new Date(), gateway_message_id: 'd2' });
    gw.messages = [incoming('d1', { direction: 'outgoing', status: 'delivered' }), incoming('d2', { direction: 'outgoing', status: 'read' })];
    await syncNewMessages();
    const status = async (id: string) => (await WaLeadMessageModel.findOne({ gateway_message_id: id }).lean())?.status;
    expect([await status('d1'), await status('d2')]).toEqual(['READ', 'READ']);
  });

  it('reads nothing while disconnected or switched off, and logs a gateway failure', async () => {
    gw.messages = [incoming('e1')];
    await WaSafetyModel.create({ connection_key: 'default', sync_messages: false });
    expect(await syncNewMessages()).toBe(0);

    await WaSafetyModel.updateOne({}, { $set: { sync_messages: true } });
    global.fetch = jest.fn(async () => new Response('{"message":"nope"}', { status: 401 })) as typeof fetch;
    expect(await syncNewMessages()).toBe(0);
    expect(await WaGatewayLogModel.findOne().lean()).toMatchObject({ code: 'KEY_REFUSED', action: 'CHECK_GATEWAY' });

    await WaConnectionModel.updateOne({}, { $set: { status: 'DISCONNECTED' } });
    expect(await syncNewMessages()).toBe(0);
  });

  it('reads kinds, times and opt-out words', () => {
    expect([messageKind('voice'), messageKind('IMAGE'), messageKind('poll'), messageKind(undefined)]).toEqual(['AUDIO', 'IMAGE', 'OTHER', 'OTHER']);
    expect(toDate(1_790_000_000).getTime()).toBe(1_790_000_000_000);
    expect(toDate(1_790_000_000_000).getTime()).toBe(1_790_000_000_000);
    expect(toDate(undefined).getTime()).toBeGreaterThan(0);
    expect(isOptOut(' Stop! ', ['stop'])).toBe(true);
    expect(isOptOut('STOP,.!!', ['stop'])).toBe(true);
    expect(isOptOut('...', ['stop'])).toBe(false);
    expect(isOptOut('stop sending please', ['stop'])).toBe(true);
    expect(isOptOut('nonstop fun', ['stop'])).toBe(false);
    expect(isOptOut('', ['stop', ''])).toBe(false);
  });
});
