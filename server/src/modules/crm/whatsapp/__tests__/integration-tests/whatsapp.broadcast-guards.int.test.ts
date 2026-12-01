import { Types } from 'mongoose';
import { sends, startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { WaUserLeadModel } from '../../whatsapp.model';
import { WaBroadcastModel, WaGatewayLogModel, WaLeadMessageModel, WaRecipientModel, WaSafetyModel } from '../../whatsapp.model.ops';
import { runBroadcastTick, runMessageTick, waBroadcasts } from '../../whatsapp.broadcast';
import { waSafety } from '../../whatsapp.safety';

/** The edges of a bulk send: too many people, nobody left, a step that breaks, a session that flickers. */
let gw: FakeGateway;
let seq = 0;
const me = { id: new Types.ObjectId().toString(), name: 'Agent' };
const badInput = { extensions: { code: 'BAD_USER_INPUT' } };
const everyone = { all_matching: true, query: {} };

const lead = (extra: Record<string, unknown> = {}) => {
  seq += 1;
  return WaUserLeadModel.create({ connection_key: 'default', phone: `9193${String(10_000_000 + seq)}`, name: `Lead ${seq}`, number_status: 'ON_WHATSAPP', ...extra });
};
const limits = (extra: Record<string, unknown> = {}) =>
  WaSafetyModel.findOneAndUpdate(
    { connection_key: 'default' },
    { $set: { send_from: '00:00', send_until: '23:59', min_gap_seconds: 20, max_gap_seconds: 20, ...extra } },
    { upsert: true }
  );
const create = (extra: Record<string, unknown> = {}) => waBroadcasts.create({ name: 'Run', selection: everyone, kind: 'TEXT', text: 'Hi', start: true, ...extra }, me);
const status = async (id: string) => (await WaBroadcastModel.findById(id).lean())?.status;

beforeEach(async () => {
  gw = await startFakeGateway();
  await limits();
});
afterEach(() => {
  stopFakeGateway();
  jest.restoreAllMocks();
});

describe('who it may cover', () => {
  it('refuses a selection larger than one bulk send, and creates nothing', async () => {
    await lead();
    jest.spyOn(WaUserLeadModel, 'countDocuments').mockResolvedValueOnce(1_000_000);
    await expect(create()).rejects.toMatchObject({ ...badInput, message: expect.stringContaining('Narrow the filter') });
    expect(await WaBroadcastModel.countDocuments()).toBe(0);
  });

  it('needs no day at all when everyone is left out', async () => {
    await lead({ do_not_campaign: true });
    expect(await waBroadcasts.preview(everyone, 'Hi')).toMatchObject({ matched: 1, eligible: 0, first_contacts: 0, days: 0, per_day: 60, sample: [] });
  });

  it('keeps a left-out person on the list with the reason, beside those it sends to', async () => {
    await lead({ do_not_campaign: true });
    await lead();
    const made = await create({ start: false });
    expect(made).toMatchObject({ status: 'DRAFT', total: 2, skipped: 1, pending: 1 });
    const rows = (await waBroadcasts.recipients(made.id, {})).items.map((r) => [r.status, r.reason]);
    expect(rows).toEqual(expect.arrayContaining([['SKIPPED', 'DO_NOT_CAMPAIGN'], ['PENDING', null]]));
  });
});

describe('one step of it', () => {
  it('waits for a message that is still going out before it calls itself done', async () => {
    await lead();
    const made = await create();
    await WaRecipientModel.updateOne({ broadcast_id: made.id }, { $set: { status: 'SENDING' } });
    await runBroadcastTick();
    expect(await status(made.id)).toBe('RUNNING');
    expect(sends(gw)).toHaveLength(0);
  });

  it('still goes out when the account that made it is not known', async () => {
    await lead();
    const made = await create();
    await WaBroadcastModel.updateOne({ _id: made.id }, { $set: { created_by: null, created_by_name: '' } });
    await runBroadcastTick();
    expect(sends(gw)).toHaveLength(1);
    expect(await WaLeadMessageModel.findOne().lean()).toMatchObject({ status: 'SENT', sent_by: null, sent_by_name: '' });
  });

  it('logs a step that breaks, books the next one and pauses, unless told not to pause', async () => {
    await lead();
    const made = await create();
    const broken = jest.spyOn(WaRecipientModel, 'findOneAndUpdate').mockImplementation(() => {
      throw new Error('db down');
    });
    await runBroadcastTick();
    expect(await WaBroadcastModel.findById(made.id).lean()).toMatchObject({ status: 'PAUSED', pause_reason: 'db down' });
    expect(await WaGatewayLogModel.findOne({ source: 'broadcast', code: 'GATEWAY_ERROR' }).lean()).toMatchObject({ message: 'A bulk send step failed.', detail: 'db down' });
    expect((await waSafety.get()).next_send_at).toEqual(expect.any(String));

    broken.mockRestore();
    await waBroadcasts.setStatus(made.id, 'RESUME');
    await limits({ auto_pause: false, next_send_at: null });
    jest.spyOn(WaRecipientModel, 'findOneAndUpdate').mockImplementation(() => {
      throw new Error('db down');
    });
    await runBroadcastTick();
    expect(await status(made.id)).toBe('RUNNING');
    expect(sends(gw)).toHaveLength(0);
  });
});

describe('a session that flickers', () => {
  it('says nothing while it is only starting again', async () => {
    await limits({ last_status: 'CONNECTED' });
    gw.session = { status: 'initializing', engineLoaded: true };
    await runMessageTick();
    expect(await WaGatewayLogModel.countDocuments()).toBe(0);
    expect((await WaSafetyModel.findOne().lean())?.last_status).toBe('CONNECTING');
  });

  it('says nothing the first time it is looked at', async () => {
    gw.session = { status: 'failed', lastError: 'auth timeout' };
    await runMessageTick();
    expect(await WaGatewayLogModel.countDocuments({ code: 'SESSION_LOST' })).toBe(0);
  });

  it('reports a lost session even when the gateway gives no reason', async () => {
    await limits({ last_status: 'CONNECTED' });
    gw.session = { status: 'disconnected' };
    await runMessageTick();
    expect(await WaGatewayLogModel.findOne().lean()).toMatchObject({ code: 'SESSION_LOST', detail: '+918791234693', action: 'RECONNECT' });
  });
});

describe('the limits form', () => {
  it('says which field is wrong, and names the whole input when it is not one', async () => {
    await expect(waSafety.save(null)).rejects.toMatchObject({ ...badInput, message: expect.stringMatching(/^input: /) });
    await expect(waSafety.save({ daily_limit: 'many' })).rejects.toMatchObject({ ...badInput, message: expect.stringMatching(/^daily_limit: /) });
  });
});
