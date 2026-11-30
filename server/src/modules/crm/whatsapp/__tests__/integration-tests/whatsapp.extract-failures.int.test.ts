import { logs } from '@observability/log';
import { startFakeGateway, stopFakeGateway, type FakeGateway } from '../fakeGateway';
import { WaContactModel, WaExtractionJobModel, WaGroupModel } from '../../whatsapp.model';
import { WaGatewayLogModel, WaLeadMessageModel } from '../../whatsapp.model.ops';
import { pickJid, resolveHiddenNumbers, runExtractionJob, syncGroupMembers } from '../../whatsapp.extract';
import { whatsappData } from '../../whatsapp.data';
import { whatsappService } from '../../whatsapp.service';

/** Extraction when the gateway answers half, oddly or not at all, and when a person stops it. */
let gw: FakeGateway;
const KEY = { connection_key: 'default' };
const member = (id: string, extra: Record<string, unknown> = {}) => ({ id, isAdmin: false, isSuperAdmin: false, ...extra });
const contact = (jid: string) => WaContactModel.findOne({ contact_jid: jid }).lean();
const newJob = () => WaExtractionJobModel.create({ ...KEY, status: 'RUNNING' });
const job = (id: unknown) => WaExtractionJobModel.findById(id).lean();

beforeEach(async () => {
  gw = await startFakeGateway();
});
afterEach(() => {
  stopFakeGateway();
  jest.restoreAllMocks();
});

describe('a job', () => {
  it('stops where it is when a person cancels it, and stays cancelled', async () => {
    gw.contacts = [{ id: '919811112222@c.us', name: 'Asha' }];
    const started = await newJob();
    await WaExtractionJobModel.updateOne({ _id: started._id }, { $set: { status: 'CANCELLED' } });

    await runExtractionJob(String(started._id), {});

    expect(await job(started._id)).toMatchObject({ status: 'CANCELLED', phase: 'cancelled', finished_at: expect.any(Date) });
    expect(await WaContactModel.countDocuments()).toBe(0);
    expect(await WaGatewayLogModel.countDocuments()).toBe(0);
  });

  it('fails with the reason when neither list can be read, and logs it', async () => {
    gw.failing = ['/groups?', '/contacts?'];
    const started = await newJob();

    await runExtractionJob(String(started._id), {});

    expect(await job(started._id)).toMatchObject({ status: 'FAILED', phase: 'failed', error: expect.stringContaining('boom') });
    expect(await WaGatewayLogModel.findOne({ message: 'The extraction stopped before it finished.' }).lean()).toMatchObject({ source: 'extraction', level: 'ERROR' });
  });

  it('never ends without a reason, even when the error has none', async () => {
    jest.spyOn(whatsappService, 'getConnection').mockRejectedValueOnce(new Error(''));
    const started = await newJob();
    await runExtractionJob(String(started._id), {});
    expect(await job(started._id)).toMatchObject({ status: 'FAILED', error: 'Extraction failed' });
  });

  it('logs a run that could not even save its own failure', async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const down = new Error('db down');
    jest.spyOn(WaExtractionJobModel, 'updateOne').mockImplementation(() => {
      throw down;
    });

    await whatsappData.startExtraction({});
    for (let i = 0; i < 100 && error.mock.calls.length === 0; i += 1) await new Promise((r) => setTimeout(r, 20));

    expect(error).toHaveBeenCalledWith('crm.whatsapp', 'extraction', { error: down });
  });
});

describe('a group the gateway answers oddly', () => {
  it('carries on when its members cannot be read, and says so', async () => {
    gw.groups = [{ id: 'g3@g.us', name: 'Readers', participants: [] }];
    gw.contacts = [{ id: '919811112222@c.us', name: 'Asha', shortName: 'Ash' }];
    gw.failing = ['/groups/g3'];

    expect(await whatsappData.sync()).toMatchObject({ groups: 1, valid: 1, members: 0 });
    expect(await contact('919811112222@c.us')).toMatchObject({ short_name: 'Ash', display_name: 'Asha' });
    expect(await WaGatewayLogModel.findOne().lean()).toMatchObject({ source: 'extraction', message: 'Reading the members of a group failed.' });
  });

  it('reads members under either name, and none when there are none', async () => {
    gw.groups = [{ id: 'g4@g.us', name: 'A', participants: [] }, { id: 'g5@g.us', name: 'B', participants: [] }];
    gw.groupDetail['g4@g.us'] = { members: [member('919800000002@c.us'), member('status@broadcast')] };

    expect(await whatsappData.sync()).toMatchObject({ groups: 2, members: 1 });
    expect((await contact('919800000002@c.us'))?.groups[0]).toMatchObject({ jid: 'g4@g.us' });
    expect(await WaGroupModel.findOne({ group_jid: 'g5@g.us' }).lean()).toMatchObject({ members_count: 0 });
  });

  it('keeps going when its recent messages cannot be read', async () => {
    gw.groups = [{ id: 'g6@g.us', name: 'Chatty', participants: [member('919800000003@c.us')] }];
    gw.failing = ['/history?'];
    const started = await newJob();

    await runExtractionJob(String(started._id), { readMessages: true });

    expect(await job(started._id)).toMatchObject({ status: 'DONE', members: 1 });
    expect(await WaLeadMessageModel.countDocuments()).toBe(0);
    expect(await WaGatewayLogModel.findOne().lean()).toMatchObject({ message: 'Reading the recent messages of a group failed.' });
  });

  it('syncs a group the CRM has never seen, with a member whose number is hidden', async () => {
    gw.groupDetail['new@g.us'] = { subject: 'New people', members: [member('550000000000001@lid')] };
    expect(await syncGroupMembers('new@g.us')).toHaveLength(1);
    expect(await WaGroupModel.findOne({ group_jid: 'new@g.us' }).lean()).toMatchObject({ name: 'New people', community_jid: null, members_count: 1, visible_members: 0 });
    expect(await contact('550000000000001@lid')).toMatchObject({ phone: '', number_hidden: true, country: '', groups_count: 1 });
  });

  it('syncs a group nobody is in, and keeps the community it already had', async () => {
    await WaGroupModel.collection.insertOne({ ...KEY, group_jid: 'empty@g.us', name: 'Empty', community_jid: 'c9@g.us' } as never);
    expect(await syncGroupMembers('empty@g.us')).toEqual([]);
    expect(await WaGroupModel.findOne({ group_jid: 'empty@g.us' }).lean()).toMatchObject({ name: 'Empty', community_jid: 'c9@g.us', community_name: '', members_count: 0 });
    expect(await WaContactModel.countDocuments()).toBe(0);
  });
});

describe('hidden numbers', () => {
  it('shows a number nobody else was extracted under', async () => {
    const row = await WaContactModel.create({ ...KEY, contact_jid: '66@lid', number_hidden: true });
    gw.phones['66@lid'] = '919811113333';
    expect(await resolveHiddenNumbers()).toBe(1);
    expect(await WaContactModel.findById(row._id).lean()).toMatchObject({ phone: '919811113333', number_hidden: false, country: 'IN' });
  });

  it('merges into a row an older release stored, which has no groups of its own', async () => {
    await WaContactModel.collection.insertMany([
      { ...KEY, contact_jid: '919811114444@c.us', phone: '919811114444' },
      { ...KEY, contact_jid: '77@lid', number_hidden: true },
    ] as never);
    gw.phones['77@lid'] = '919811114444';

    expect(await resolveHiddenNumbers()).toBe(1);

    expect(await contact('77@lid')).toBeNull();
    expect(await contact('919811114444@c.us')).toMatchObject({ phone: '919811114444', groups: [], communities: [], groups_count: 0 });
  });

  it('moves only the groups the other row does not know yet', async () => {
    await WaContactModel.create([
      { ...KEY, contact_jid: '919811115555@c.us', phone: '919811115555', groups: [{ jid: 'g1', name: 'Runners' }], groups_count: 1 },
      { ...KEY, contact_jid: '78@lid', number_hidden: true, groups: [{ jid: 'g1', name: 'Runners' }, { jid: 'g2', name: 'Foodies' }], groups_count: 2 },
    ]);
    gw.phones['78@lid'] = '919811115555';

    expect(await resolveHiddenNumbers()).toBe(1);

    const merged = await contact('919811115555@c.us');
    expect(merged?.groups.map((g) => g.jid)).toEqual(['g1', 'g2']);
    expect(merged?.groups_count).toBe(2);
  });

  it('logs a lookup that fails and leaves the contact hidden', async () => {
    await WaContactModel.create({ ...KEY, contact_jid: '88@lid', number_hidden: true });
    gw.failing = ['/phone'];
    expect(await resolveHiddenNumbers()).toBe(0);
    expect(await contact('88@lid')).toMatchObject({ number_hidden: true, phone: '' });
    expect(await WaGatewayLogModel.findOne().lean()).toMatchObject({ source: 'extraction', message: 'Looking up a hidden number failed.' });
  });
});

describe('ids', () => {
  it('reads an id however the engine writes it', () => {
    expect(pickJid(null)).toBe('');
    expect(pickJid('a@c.us')).toBe('a@c.us');
    expect(pickJid({ id: 'b@c.us' })).toBe('b@c.us');
    expect(pickJid({ id: { _serialized: 'c@c.us' } })).toBe('c@c.us');
    expect(pickJid({ jid: { id: 'd@c.us' } })).toBe('d@c.us');
    expect(pickJid({ chatId: {} })).toBe('');
    expect(pickJid({})).toBe('');
  });
});
