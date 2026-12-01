import { Types } from 'mongoose';
import { sends, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { WaContactModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaLeadMessageModel } from '../../whatsapp.model.ops';
import { syncNewMessages } from '../../whatsapp.ingest';
import { checkContent, deliver, waMessages } from '../../whatsapp.messages';
import { whatsappService } from '../../whatsapp.service';

/** Messages the gateway hands over half filled in, and sends it answers without saying much. */
let gw: FakeGateway;
const PHONE = '919811112222';
const JID = `${PHONE}@c.us`;
const me = { id: new Types.ObjectId().toString(), name: 'Agent' };
const lead = (extra: Record<string, unknown> = {}) => WaUserLeadModel.create({ connection_key: 'default', phone: PHONE, name: 'Asha Rao', ...extra });
const savedLead = () => WaUserLeadModel.findOne({ phone: PHONE }).lean();
const now = () => Math.floor(Date.now() / 1000);
const incoming = (id: string, extra: Record<string, unknown> = {}) => ({ waMessageId: id, chatId: JID, body: 'Hello', type: 'text', direction: 'incoming', timestamp: now(), ...extra });
const stored = (id: string) => WaLeadMessageModel.findOne({ gateway_message_id: id }).lean();

beforeEach(async () => {
  gw = await startFakeGateway();
  await WaLeadMessageModel.createIndexes();
});
afterEach(() => {
  stopFakeGateway();
  jest.restoreAllMocks();
});

describe('sending', () => {
  const photo = { phone: PHONE, kind: 'IMAGE' as const, media_url: 'https://ik.imagekit.io/duncit/a.jpg' };

  it('sends a file alone, with no caption, name or type', async () => {
    expect(checkContent(photo)).toEqual({ kind: 'IMAGE', text: '', media_url: photo.media_url, file_name: null, mime_type: null });
    await lead();
    await waMessages.send(photo, me);
    expect(sends(gw)[0].body).toEqual({ chatId: JID, url: photo.media_url });
  });

  it('keeps whichever id the gateway gives, and works without one', async () => {
    const real = global.fetch;
    const answerSend = (body: unknown) => {
      global.fetch = jest.fn(async (url: unknown, init?: RequestInit) =>
        String(url).includes('/messages/send-') ? new Response(JSON.stringify(body), { status: 201 }) : real(String(url), init)
      ) as typeof fetch;
    };
    const conn = await whatsappService.getConnection();
    const send = { phone: PHONE, kind: 'TEXT' as const, text: 'Hi', media_url: null, file_name: null, mime_type: null };

    answerSend({ id: 'other-id' });
    expect(await deliver(conn, send, me)).toMatchObject({ ok: true, message: { gateway_message_id: 'other-id' } });
    answerSend({});
    expect(await deliver(conn, send, me)).toMatchObject({ ok: true, message: { status: 'SENT', gateway_message_id: null } });
    expect(await WaLeadMessageModel.countDocuments({ status: 'SENT' })).toBe(2);
  });

  it('records a send it could not save as failed, with the reason', async () => {
    const conn = await whatsappService.getConnection();
    const send = { phone: PHONE, kind: 'TEXT' as const, text: 'Hi', media_url: null, file_name: null, mime_type: null };
    jest.spyOn(WaLeadMessageModel, 'updateOne').mockImplementationOnce(() => {
      throw new Error('db down');
    });
    expect(await deliver(conn, send, me)).toMatchObject({ ok: false, reason: 'db down', code: 'GATEWAY_ERROR', streak: 1 });
    expect(await WaLeadMessageModel.findOne().lean()).toMatchObject({ status: 'FAILED', error: 'db down' });
  });

  it('names the bulk send a message belongs to', async () => {
    const broadcastId = new Types.ObjectId();
    const conn = await whatsappService.getConnection();
    await deliver(conn, { phone: PHONE, kind: 'TEXT', text: 'Hi', media_url: null, file_name: null, mime_type: null }, me, broadcastId);
    expect((await waMessages.list(PHONE)).items[0]).toMatchObject({ text: 'Hi', broadcast_id: String(broadcastId) });
  });

  it('remembers a number that is on WhatsApp, and shows no picture when it cannot be read', async () => {
    const row = await lead();
    expect(await waMessages.checkNumber(String(row._id))).toMatchObject({ number_status: 'ON_WHATSAPP', number_checked_at: expect.any(Date) });
    gw.failing = ['/profile-picture'];
    expect(await waMessages.profilePicture(PHONE)).toBeNull();
  });

  it('always says why a chat could not be read', async () => {
    jest.spyOn(whatsappService, 'getConnection').mockRejectedValueOnce(new Error(''));
    await expect(waMessages.sync(PHONE)).rejects.toThrow('The chat could not be read.');
  });
});

describe('a chat read back', () => {
  it('finds the other person from either side, and leaves out what it cannot place', async () => {
    await lead();
    gw.history[JID] = [
      { id: 'h1', from: JID, body: 'From them', type: 'text', timestamp: now() },
      { id: 'h2', to: JID, fromMe: true, body: 'From us', type: 'text', timestamp: now() },
      { id: 'h3', from: JID, type: 'image', timestamp: now() },
      { from: JID, body: 'No id', type: 'text', timestamp: now() },
      { id: 'h5', body: 'Nobody', type: 'text', timestamp: now() },
    ];
    expect(await waMessages.sync(PHONE)).toBe(3);
    expect(await stored('h1')).toMatchObject({ direction: 'IN', chat_jid: JID });
    expect(await stored('h2')).toMatchObject({ direction: 'OUT', chat_jid: JID });
    expect(await stored('h3')).toMatchObject({ kind: 'IMAGE', text: '', has_media: true });
  });
});

describe('new messages on the account', () => {
  it('reads every page the gateway holds', async () => {
    await lead();
    gw.messages = Array.from({ length: 130 }, (_, i) => incoming(`p${i}`));
    expect(await syncNewMessages()).toBe(130);
    expect(gw.calls.filter((c) => c.path.includes('/messages?'))).toHaveLength(2);
    expect(await savedLead()).toMatchObject({ messages_received: 130 });
  });

  it('stops after the last page it may read', async () => {
    await lead();
    gw.messages = Array.from({ length: 1_200 }, (_, i) => incoming(`q${i}`));
    expect(await syncNewMessages()).toBe(1_000);
    expect(gw.calls.filter((c) => c.path.includes('/messages?'))).toHaveLength(10);
  });

  it('keeps the newest message as the last one, whatever order they arrive in', async () => {
    await lead();
    gw.messages = [incoming('n1', { body: 'newest', timestamp: now() }), incoming('n2', { body: 'older', timestamp: now() - 600 })];
    expect(await syncNewMessages()).toBe(2);
    expect(await savedLead()).toMatchObject({ last_message_text: 'newest', messages_received: 2 });
  });

  it('stores a message with no body, status or group name, and leaves out one with no chat or author', async () => {
    await lead();
    gw.messages = [
      incoming('s1', { body: undefined, type: 'image' }),
      incoming('s2', { direction: 'outgoing' }),
      incoming('s3', { direction: 'outgoing', status: 'queued' }),
      incoming('s4', { chatId: 'g@g.us', author: JID }),
      incoming('s5', { chatId: undefined }),
      incoming('s6', { chatId: 'g@g.us' }),
    ];
    expect(await syncNewMessages()).toBe(4);
    expect(await stored('s1')).toMatchObject({ text: '', kind: 'IMAGE', status: 'RECEIVED' });
    expect(await stored('s2')).toMatchObject({ status: 'SENT' });
    expect(await stored('s3')).toMatchObject({ status: 'SENT' });
    expect(await stored('s4')).toMatchObject({ group_jid: 'g@g.us', group_name: '' });
  });

  it('names a contact from a group post by its author or the contact beside it', async () => {
    await WaContactModel.create({ connection_key: 'default', contact_jid: JID, phone: PHONE });
    gw.groups = [];
    gw.history['g@g.us'] = [
      { id: 'a1', contact: { id: JID, pushName: 'Asha' }, body: 'Me', type: 'text', timestamp: now() },
      { id: 'a2', body: 'Nobody', type: 'text', timestamp: now() },
    ];
    const { recordGroupMessages } = await import('../../whatsapp.ingest');
    await recordGroupMessages(gw.history['g@g.us'] as never, { jid: 'g@g.us', name: 'Runners' }, '918791234693');
    expect(await WaContactModel.findOne({ contact_jid: JID }).lean()).toMatchObject({ push_name: 'Asha', messages_count: 1 });
    expect(await WaLeadMessageModel.countDocuments()).toBe(1);
  });

  it('keeps a privacy id it cannot place out of the CRM, and other people’s numbers as they are', async () => {
    await lead();
    gw.phones['91@lid'] = PHONE;
    gw.messages = [
      incoming('u1', { chatId: '91@lid' }),
      incoming('u2', { chatId: '92@lid' }),
      incoming('u3'),
    ];
    expect(await syncNewMessages()).toBe(2);
    expect(await stored('u1')).toMatchObject({ phone: PHONE });
    expect(await stored('u2')).toBeNull();

    gw.failing = ['/phone'];
    gw.messages = [incoming('u4', { chatId: '93@lid' })];
    expect(await syncNewMessages()).toBe(0);
  });
});
