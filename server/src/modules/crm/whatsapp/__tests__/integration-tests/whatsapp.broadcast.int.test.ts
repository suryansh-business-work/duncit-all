import { Types } from 'mongoose';
import { sends, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { WaConnectionModel, WaUserLeadModel } from '../../whatsapp.model';
import { WaBroadcastModel, WaGatewayLogModel, WaLeadMessageModel, WaRecipientModel, WaSafetyModel } from '../../whatsapp.model.ops';
import { broadcastText, runBroadcastTick, runMessageTick, skipReason, waBroadcasts } from '../../whatsapp.broadcast';
import { bulkBlock, insideSendHours, nextGapMs, startOfAppDay, waSafety } from '../../whatsapp.safety';
import { whatsappService } from '../../whatsapp.service';

/** Bulk sends and the limits that protect the linked number. */
let gw: FakeGateway;
let seq = 0;
const me = { id: new Types.ObjectId().toString(), name: 'Agent' };
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
const DAY = 24 * 60 * 60 * 1000;

const lead = (extra: Record<string, unknown> = {}) => {
  seq += 1;
  return WaUserLeadModel.create({ connection_key: 'default', phone: `9196${String(10_000_000 + seq)}`, name: `Lead ${seq}`, number_status: 'ON_WHATSAPP', ...extra });
};
const limits = (extra: Record<string, unknown> = {}) =>
  WaSafetyModel.findOneAndUpdate(
    { connection_key: 'default' },
    { $set: { send_from: '00:00', send_until: '23:59', min_gap_seconds: 20, max_gap_seconds: 20, opt_out_footer: 'Reply STOP', ...extra } },
    { upsert: true }
  );
const everyone = { all_matching: true, query: {} };
const create = (extra: Record<string, unknown> = {}) => waBroadcasts.create({ name: 'Saturday run', selection: everyone, kind: 'TEXT', text: 'Hi {{first_name|there}}', start: true, ...extra }, me);
/** Let the next message go out now, whatever the booked gap. */
const skipGap = () => WaSafetyModel.updateOne({ connection_key: 'default' }, { $set: { next_send_at: null } });
const blocked = async () => bulkBlock(await whatsappService.getConnection());
const status = async (id: string) => (await WaBroadcastModel.findById(id).lean())?.status;

beforeEach(async () => {
  gw = await startFakeGateway();
  await limits();
});
afterEach(stopFakeGateway);

describe('who a bulk send reaches', () => {
  it('says who is left out and why, how many are strangers, and how many days it takes', async () => {
    await limits({ daily_limit: 2, new_contacts_daily_limit: 1 });
    await lead({ messages_received: 1 });
    await lead();
    await lead();
    await lead({ do_not_campaign: true });
    await lead({ opted_out_at: new Date(), do_not_campaign: true });
    await lead({ last_sent_at: new Date(Date.now() - DAY) });
    await lead({ number_status: 'NOT_ON_WHATSAPP' });

    const preview = await waBroadcasts.preview(everyone, 'See https://duncit.com');

    expect(preview).toMatchObject({ matched: 7, eligible: 3, do_not_campaign: 1, opted_out: 1, cooldown: 1, not_on_whatsapp: 1, blocked: 4, first_contacts: 2, per_day: 2, days: 2 });
    expect(preview.warnings).toEqual(['MOSTLY_STRANGERS', 'HAS_LINK', 'NO_NAME']);
    expect(preview.sample[0].text).toBe('See https://duncit.com\n\nReply STOP');
  });

  it('warns when nothing connects, new people are off, the footer is empty or sends keep failing', async () => {
    await limits({ new_contacts_daily_limit: 0, opt_out_footer: '', consecutive_failures: 9 });
    await WaConnectionModel.updateOne({}, { $set: { status: 'DISCONNECTED' } });
    await lead();
    expect((await waBroadcasts.preview(everyone, 'Hi {{name}}')).warnings).toEqual(['NOT_CONNECTED', 'MOSTLY_STRANGERS', 'NO_OPT_OUT', 'NEW_CONTACTS_OFF', 'FAILING']);
  });

  it('refuses nobody, only left-out people, no name, no content and a disconnected start', async () => {
    await expect(create()).rejects.toMatchObject(badInput);
    await lead({ do_not_campaign: true });
    await expect(create()).rejects.toMatchObject(badInput);
    await lead();
    await expect(create({ name: ' ' })).rejects.toMatchObject(badInput);
    await expect(create({ text: '' })).rejects.toMatchObject(badInput);
    await WaConnectionModel.updateOne({}, { $set: { status: 'ERROR' } });
    await expect(create()).rejects.toThrow(/Connect/);
    expect(await WaBroadcastModel.countDocuments()).toBe(0);
  });

  it('gives each reason its own code, the person’s own wish first', () => {
    const base = { phone: '1', number_status: 'ON_WHATSAPP', messages_sent: 0, messages_received: 0 } as never as Parameters<typeof skipReason>[0];
    const why = (extra: Record<string, unknown>) => skipReason({ ...base, ...extra } as typeof base, { cooldown_days: 7 });
    expect(why({})).toBeNull();
    expect(why({ opted_out_at: new Date(), do_not_campaign: true })).toBe('OPTED_OUT');
    expect(why({ do_not_campaign: true })).toBe('DO_NOT_CAMPAIGN');
    expect(why({ number_status: 'NOT_ON_WHATSAPP' })).toBe('NOT_ON_WHATSAPP');
    expect(why({ last_sent_at: new Date(Date.now() - 6 * DAY) })).toBe('COOLDOWN');
    expect(why({ last_sent_at: new Date(Date.now() - 8 * DAY) })).toBeNull();
  });

  it('adds the opt-out line once', () => {
    expect(broadcastText('Hi\n\nReply STOP', null, 'Reply STOP')).toBe('Hi\n\nReply STOP');
    expect(broadcastText('', null, 'Reply STOP')).toBe('Reply STOP');
    expect(broadcastText('Hi', null, ' ')).toBe('Hi');
  });
});

describe('sending', () => {
  it('sends one message a tick, waits the gap, and finishes', async () => {
    const [a, b] = [await lead({ name: 'Asha Rao', messages_received: 1 }), await lead()];
    const made = await create();
    expect(made).toMatchObject({ status: 'RUNNING', total: 2, pending: 2, created_by_name: 'Agent' });

    await runBroadcastTick();
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(1);
    // The person who wrote before goes first.
    expect(sends(gw)[0].body).toMatchObject({ chatId: `${a.phone}@c.us`, text: 'Hi Asha\n\nReply STOP' });

    await skipGap();
    await runBroadcastTick();
    await skipGap();
    await runBroadcastTick();

    expect(sends(gw)[1].body).toMatchObject({ chatId: `${b.phone}@c.us` });
    expect(await waBroadcasts.get(made.id)).toMatchObject({ status: 'DONE', sent: 2, pending: 0, failed: 0, finished_at: expect.any(String) });
  });

  it('leaves out a person flagged, opted out or deleted after the send was prepared', async () => {
    const [a, b, c] = [await lead(), await lead(), await lead()];
    const made = await create();
    await WaUserLeadModel.updateOne({ _id: a._id }, { $set: { do_not_campaign: true } });
    await WaUserLeadModel.updateOne({ _id: b._id }, { $set: { opted_out_at: new Date() } });
    await WaUserLeadModel.deleteOne({ _id: c._id });

    for (let i = 0; i < 4; i += 1) await runBroadcastTick();

    expect(sends(gw)).toHaveLength(0);
    expect(await waBroadcasts.get(made.id)).toMatchObject({ status: 'DONE', sent: 0, skipped: 3 });
    const reasons = (await waBroadcasts.recipients(made.id, { sort_by: 'phone', sort_dir: 'asc' })).items.map((r) => r.reason).sort();
    expect(reasons).toEqual(['DO_NOT_CAMPAIGN', 'LEAD_DELETED', 'OPTED_OUT']);
  });

  it('checks an unchecked number first and leaves out one that is not on WhatsApp', async () => {
    const row = await lead({ number_status: 'UNKNOWN' });
    gw.onWhatsapp[row.phone] = false;
    const made = await create();
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(0);
    expect((await waBroadcasts.recipients(made.id, {})).items[0]).toMatchObject({ status: 'SKIPPED', reason: 'NOT_ON_WHATSAPP' });
  });

  it('holds new people back past their daily limit without dropping them', async () => {
    await limits({ new_contacts_daily_limit: 1 });
    await lead();
    await lead();
    const made = await create();
    await runBroadcastTick();
    await skipGap();
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(1);
    expect(await waBroadcasts.get(made.id)).toMatchObject({ status: 'RUNNING', pending: 1 });
    expect((await WaSafetyModel.findOne().lean())?.next_send_at?.getTime()).toBeGreaterThan(Date.now() + 60_000);
  });

  it('pauses by itself after repeated failures, and says so in the logs', async () => {
    await limits({ max_consecutive_failures: 2 });
    await lead();
    await lead();
    await lead();
    const made = await create();
    gw.sendError = { status: 500, message: 'boom' };
    await runBroadcastTick();
    expect(await status(made.id)).toBe('RUNNING');
    await skipGap();
    await runBroadcastTick();

    expect(await waBroadcasts.get(made.id)).toMatchObject({ status: 'PAUSED', pause_reason: 'GATEWAY_ERROR', failed: 2, pending: 1 });
    expect(await WaGatewayLogModel.findOne({ code: 'BROADCAST_PAUSED' }).lean()).toMatchObject({ action: 'PAUSE_SENDING' });

    // Resuming is a person's decision: it clears the streak.
    gw.sendError = null;
    await waBroadcasts.setStatus(made.id, 'RESUME');
    await skipGap();
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(3);
  });

  it('pauses at once when WhatsApp restricts the account', async () => {
    await lead();
    await lead();
    const made = await create();
    gw.sendError = { status: 403, message: 'Account restricted (tos_block)' };
    await runBroadcastTick();
    expect(await status(made.id)).toBe('PAUSED');
  });

  it('pauses when the number is no longer connected, and keeps running when told not to', async () => {
    await lead();
    const made = await create();
    gw.session = { status: 'disconnected', engineLoaded: true };
    await limits({ auto_pause: false });
    await runBroadcastTick();
    expect(await status(made.id)).toBe('RUNNING');
    await limits({ auto_pause: true });
    await runBroadcastTick();
    expect(await waBroadcasts.get(made.id)).toMatchObject({ status: 'PAUSED', pause_reason: 'NOT_CONNECTED' });
    expect(sends(gw)).toHaveLength(0);
  });

  it('stays silent outside the hours and past the limits', async () => {
    await lead();
    await create();
    await limits({ send_from: '00:00', send_until: '00:00' });
    await runBroadcastTick();
    await limits({ send_until: '23:59', daily_limit: 1 });
    await WaLeadMessageModel.create({ phone: '911234567890', chat_jid: 'x@c.us', direction: 'OUT', status: 'SENT', sent_at: new Date() });
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(0);
    expect(await blocked()).toBe('DAILY_LIMIT');
    await limits({ daily_limit: 10, hourly_limit: 1 });
    expect(await blocked()).toBe('HOURLY_LIMIT');
    await limits({ hourly_limit: 10, next_send_at: new Date(Date.now() + 60_000) });
    expect(await blocked()).toBe('GAP');
    await limits({ next_send_at: null, consecutive_failures: 3 });
    expect(await blocked()).toBe('FAILING');
    await limits({ consecutive_failures: 0 });
    expect(await blocked()).toBeNull();
  });

  it('never sends again to a person whose send was cut off by a restart', async () => {
    const row = await lead();
    const made = await create();
    await WaRecipientModel.collection.updateOne({ phone: row.phone }, { $set: { status: 'SENDING', updated_at: new Date(Date.now() - 60 * 60 * 1000) } });
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(0);
    expect((await waBroadcasts.recipients(made.id, {})).items[0]).toMatchObject({ status: 'FAILED', reason: 'INTERRUPTED' });
    expect(await waBroadcasts.get(made.id)).toMatchObject({ status: 'DONE', failed: 1 });
  });

  it('does nothing with no running send', async () => {
    await runBroadcastTick();
    expect(gw.calls).toHaveLength(0);
  });
});

describe('managing', () => {
  it('drafts, starts, pauses, resumes and cancels, and refuses a step that does not fit', async () => {
    await lead();
    const made = await create({ start: false });
    expect(made.status).toBe('DRAFT');
    await expect(waBroadcasts.setStatus(made.id, 'PAUSE')).rejects.toMatchObject(badInput);
    await expect(waBroadcasts.setStatus(made.id, 'EXPLODE')).rejects.toMatchObject(badInput);
    expect(await waBroadcasts.setStatus(made.id, 'START')).toMatchObject({ status: 'RUNNING', started_at: expect.any(String) });
    expect((await waBroadcasts.setStatus(made.id, 'PAUSE')).status).toBe('PAUSED');
    expect((await waBroadcasts.setStatus(made.id, 'RESUME')).status).toBe('RUNNING');
    expect(await waBroadcasts.pauseAll()).toBe(1);
    expect(await waBroadcasts.setStatus(made.id, 'CANCEL')).toMatchObject({ status: 'CANCELLED', finished_at: expect.any(String) });
    await expect(waBroadcasts.get(new Types.ObjectId().toString())).rejects.toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('lists bulk sends and recipients with filters', async () => {
    const row = await lead();
    const made = await create({ start: false });
    expect(await waBroadcasts.list({ search: 'saturday', filters: [{ field: 'status', op: 'eq', value: 'DRAFT' }] })).toMatchObject({ total: 1 });
    expect((await waBroadcasts.recipients(made.id, { search: row.phone })).items).toHaveLength(1);
    expect((await waBroadcasts.recipients(made.id, { filters: [{ field: 'status', op: 'eq', value: 'SENT' }] })).total).toBe(0);
  });
});

describe('sending limits', () => {
  const valid = {
    daily_limit: 80, hourly_limit: 20, new_contacts_daily_limit: 40, min_gap_seconds: 45, max_gap_seconds: 90, send_from: '09:00', send_until: '20:00',
    cooldown_days: 5, max_consecutive_failures: 3, check_numbers: true, opt_out_keywords: ['STOP', 'stop', 'bas'], opt_out_footer: 'Reply STOP', auto_pause: true, sync_messages: true,
  };

  it('saves valid limits and reports today’s use and health', async () => {
    await WaLeadMessageModel.create({ phone: '911234567890', chat_jid: 'x@c.us', direction: 'OUT', status: 'SENT', is_first_contact: true, sent_at: new Date() });
    const saved = await waSafety.save(valid);
    expect(saved).toMatchObject({ daily_limit: 80, opt_out_keywords: ['stop', 'bas'], sent_today: 1, sent_last_hour: 1, new_contacts_today: 1 });
  });

  it('refuses limits past the ceilings or out of order', async () => {
    const bad = (patch: Record<string, unknown>) => expect(waSafety.save({ ...valid, ...patch })).rejects.toMatchObject(badInput);
    await bad({ daily_limit: 501 });
    await bad({ hourly_limit: 0 });
    await bad({ min_gap_seconds: 5 });
    await bad({ max_gap_seconds: 30 });
    await bad({ send_until: '08:00' });
    await bad({ send_from: '25:00' });
    await bad({ new_contacts_daily_limit: 81 });
    await bad({ opt_out_keywords: [] });
    await bad({ cooldown_days: 1.5 });
  });

  it('reads the number’s health from its connection, limits and errors', async () => {
    await waSafety.save({ ...valid, send_from: '00:00', send_until: '23:59', daily_limit: 1, new_contacts_daily_limit: 1, hourly_limit: 1 });
    expect(await waSafety.get()).toMatchObject({ health: 'OK', reasons: [] });

    await WaLeadMessageModel.create({ phone: '911234567890', chat_jid: 'x@c.us', direction: 'OUT', status: 'SENT', is_first_contact: true, sent_at: new Date() });
    expect(await waSafety.get()).toMatchObject({ health: 'CAUTION', reasons: ['DAILY_LIMIT', 'HOURLY_LIMIT', 'NEW_CONTACTS_LIMIT'] });

    await WaConnectionModel.updateOne({}, { $set: { status: 'ERROR', last_error: 'WhatsApp restricted this account (tos_block).' } });
    expect((await waSafety.get()).health).toBe('STOP');
    expect((await waSafety.get()).reasons).toEqual(expect.arrayContaining(['NOT_CONNECTED', 'RESTRICTED']));
  });

  it('calls for caution when many people ask to stop', async () => {
    await limits();
    const rows = Array.from({ length: 20 }, (_, i) => ({ connection_key: 'default', broadcast_id: new Types.ObjectId(), lead_id: new Types.ObjectId(), phone: `91900000${1000 + i}`, status: 'SENT', sent_at: new Date() }));
    await WaRecipientModel.insertMany(rows);
    await lead({ opted_out_at: new Date() });
    expect((await waSafety.get()).reasons).toContain('HIGH_OPT_OUT');
  });

  it('keeps the gap inside its bounds and the day on the app’s clock', () => {
    for (let i = 0; i < 20; i += 1) {
      const gap = nextGapMs({ min_gap_seconds: 30, max_gap_seconds: 31 });
      expect(gap).toBeGreaterThanOrEqual(30_000);
      expect(gap).toBeLessThanOrEqual(31_000);
    }
    expect(nextGapMs({ min_gap_seconds: 1, max_gap_seconds: 1 })).toBe(20_000);
    expect(startOfAppDay(new Date('2026-11-30T20:00:00Z')).toISOString()).toBe('2026-11-30T18:30:00.000Z');
    expect(insideSendHours({ send_from: '09:00', send_until: '21:00' }, new Date('2026-11-30T04:00:00Z'))).toBe(true);
    expect(insideSendHours({ send_from: '09:00', send_until: '21:00' }, new Date('2026-11-30T16:00:00Z'))).toBe(false);
  });
});

describe('watching the connection', () => {
  it('logs a lost session once and closes the log when it is back', async () => {
    await limits({ last_status: 'CONNECTED' });
    gw.session = { status: 'failed', lastError: 'auth timeout' };
    await runMessageTick();
    await runMessageTick();
    expect(await WaGatewayLogModel.find().lean()).toEqual([expect.objectContaining({ code: 'SESSION_LOST', count: 1, action: 'RECONNECT', resolved_at: null })]);

    gw.session = { status: 'ready', engineLoaded: true };
    await runMessageTick();
    expect((await WaGatewayLogModel.findOne().lean())?.resolved_note).toBe('AUTO');
  });

  it('names a restriction, and says nothing about a number nobody linked', async () => {
    await limits({ last_status: 'CONNECTED' });
    gw.session = { status: 'failed', restriction: { kind: 'tos_block' } };
    await runMessageTick();
    expect(await WaGatewayLogModel.findOne().lean()).toMatchObject({ code: 'ACCOUNT_RESTRICTED' });

    await WaGatewayLogModel.deleteMany({});
    await WaConnectionModel.updateOne({}, { $set: { connected_at: null } });
    await limits({ last_status: 'CONNECTED' });
    await runMessageTick();
    expect(await WaGatewayLogModel.countDocuments()).toBe(0);
  });
});
