import { Types } from 'mongoose';
import { makeContext } from '../../../../../../test/harness';
import { logs } from '@observability/log';
import { sendEmail } from '@services/email/email.service';
import { alertStaff } from '@services/notify/staffAlert';
import { runRedressSweep, startRedressScheduler } from '@services/redress/redress.scheduler';
import { UserModel } from '@modules/access/user/user.model';
import { grievanceResolvers } from '@modules/content/grievance/grievance.resolver';
import { grievanceService } from '@modules/content/grievance/grievance.service';
import { issueCaptcha } from '@modules/platform/captcha/captcha.service';
import { GrievanceTicketModel } from '@modules/content/grievance/grievanceTicket.model';
import { legalInfoResolvers } from '@modules/content/legalInfo/legalInfo.resolver';
import { StoreGrievanceModel } from '../../storeGrievance.model';
import { storeGrievanceService } from '../../storeGrievance.service';
import { storeLegalResolvers } from '../../storeLegal.resolver';

jest.mock('@services/email/email.service', () => ({
  ...jest.requireActual('@services/email/email.service'),
  sendEmail: jest.fn(),
}));
jest.mock('@services/notify/staffAlert', () => ({
  ...jest.requireActual('@services/notify/staffAlert'),
  alertStaff: jest.fn(),
}));

jest.mock('@modules/platform/captcha/captcha.image', () => ({
  CAPTCHA_LENGTH: 5,
  generateCaptchaCode: () => 'AB3CD',
  renderCaptchaImage: () => 'image',
}));

const mailed = sendEmail as jest.Mock;
const alerted = alertStaff as jest.Mock;
const DAY = 86_400_000;

const complaint = {
  name: 'Aarav Sharma',
  email: 'aarav@example.test',
  phone: '9876543210',
  subject: 'Wrong size',
  description: 'I ordered 3 kg and got 1 kg.',
};
const entity = {
  legal_name: 'Sample Entity',
  registered_address: '1 Test Road, Lucknow',
  support_email: 'help@sample.test',
  support_phone: '9876543210',
};
const officer = { name: 'Priya Menon', designation: 'Grievance Officer', email: 'priya@sample.test', phone: '9123456780' };

const storeStaff = makeContext({ roles: ['ECOMM_STORE_MANAGER'] });
const legalStaff = makeContext({ roles: ['LEGAL_MANAGER'] });
const guest = makeContext(null);

/** Moves a record's clock back, past mongoose's own timestamps. */
const age = (model: typeof StoreGrievanceModel | typeof GrievanceTicketModel, id: string, ms: number, set = {}) =>
  model.collection.updateOne({ _id: new Types.ObjectId(id) }, { $set: { created_at: new Date(Date.now() - ms), ...set } });

beforeEach(() => {
  jest.clearAllMocks();
  mailed.mockResolvedValue({ skipped: false });
  alerted.mockResolvedValue(undefined);
});
afterEach(async () => {
  jest.restoreAllMocks();
  await Promise.all([StoreGrievanceModel.deleteMany({}), GrievanceTicketModel.deleteMany({})]);
});

describe('the two desks never mix', () => {
  it('files each complaint in its own queue, with its own numbers, staff and emails', async () => {
    const store = await storeGrievanceService.submit(null, { ...complaint, category: 'QUALITY_OR_EXPIRY', order_no: ' ord_1 ' });
    const duncit = await grievanceService.submit(null, complaint);

    expect(store).toMatchObject({ category: 'QUALITY_OR_EXPIRY', order_no: 'ord_1', status: 'RECEIVED' });
    expect(store.grievance_no).toMatch(/^SGR-/);
    expect(duncit.grievance_no).toMatch(/^GRV-/);
    expect((await storeLegalResolvers.Query.storeGrievancesTable({}, {}, storeStaff)).rows.map((row) => row.grievance_no)).toEqual([store.grievance_no]);
    expect((await grievanceService.table()).rows.map((row) => row.grievance_no)).toEqual([duncit.grievance_no]);
    expect(await storeGrievanceService.track(duncit.grievance_no, complaint.email)).toBeNull();
    expect(await grievanceService.track(store.grievance_no, complaint.email)).toBeNull();
    expect(mailed.mock.calls.map(([mail]) => mail.template)).toEqual(['store-grievance-received', 'grievance-received']);
    expect(alerted.mock.calls.map(([alert]) => alert.desk)).toEqual(['STORE', 'LEGAL']);
  });

  it("keeps Duncit Legal out of the store's queue and the store out of Duncit's", () => {
    for (const read of [storeLegalResolvers.Query.storeGrievancesTable, storeLegalResolvers.Query.storeGrievanceStats]) {
      expect(() => read({}, {} as never, legalStaff)).toThrow();
      expect(() => read({}, {} as never, guest)).toThrow();
    }
    expect(() => storeLegalResolvers.Query.storeGrievance({}, { id: 'x' }, legalStaff)).toThrow();
    expect(() => storeLegalResolvers.Mutation.storeUpdateGrievance({}, { id: 'x', input: {} }, legalStaff)).toThrow();
    expect(() => storeLegalResolvers.Mutation.storeSaveLegalInfo({}, { input: entity }, legalStaff)).toThrow();
    expect(() => storeLegalResolvers.Mutation.storeSaveGrievanceOfficer({}, { input: officer }, legalStaff)).toThrow();
    expect(() => legalInfoResolvers.Mutation.saveLegalInfo({}, { input: entity }, storeStaff)).toThrow();
    expect(() => grievanceResolvers.Query.grievanceTicketsTable({}, {} as never, storeStaff)).toThrow();
  });

  it('publishes separate business details and officers', async () => {
    await storeLegalResolvers.Mutation.storeSaveLegalInfo({}, { input: { ...entity, legal_name: 'Store Entity' } }, storeStaff);
    const withOfficer = await storeLegalResolvers.Mutation.storeSaveGrievanceOfficer({}, { input: officer }, storeStaff);
    expect(withOfficer).toMatchObject({ legal_name: 'Store Entity', officer: { name: 'Priya Menon', address: '' } });

    expect(await legalInfoResolvers.Query.legalInfo()).toMatchObject({ legal_name: '', updated_at: null });
    await legalInfoResolvers.Mutation.saveLegalInfo({}, { input: entity }, legalStaff);
    expect(await legalInfoResolvers.Query.legalInfo()).toMatchObject({ legal_name: 'Sample Entity' });
    expect(await storeLegalResolvers.Query.storeLegalInfo()).toMatchObject({ legal_name: 'Store Entity' });
    expect((await grievanceService.officer()).name).not.toBe('Priya Menon');

    await storeGrievanceService.submit(null, complaint);
    expect(mailed.mock.calls[0][0].vars.officer_block).toBe('Priya Menon · Grievance Officer · priya@sample.test · 9123456780');
  });
});

describe('raising a complaint', () => {
  const submit = (input: object, ctx = guest) =>
    storeLegalResolvers.Mutation.storeSubmitGrievance({}, { input: { ...complaint, category: 'DELIVERY', ...input } as never }, ctx);

  it('asks a visitor for the human check but not a signed-in shopper', async () => {
    expect(() => submit({})).toThrow('Please complete the verification below.');
    const { token } = issueCaptcha();
    expect(await submit({ captcha_token: token, captcha_answer: 'ab3cd' })).toMatchObject({ subject: 'Wrong size' });
    const shopper = makeContext({});
    await submit({}, shopper);
    expect(await storeLegalResolvers.Query.storeMyGrievances({}, {}, shopper)).toEqual([
      expect.objectContaining({ subject: 'Wrong size', status: 'RECEIVED' }),
    ]);
    expect(await storeLegalResolvers.Query.storeMyGrievances({}, {}, makeContext({}))).toEqual([]);
    expect(() => storeLegalResolvers.Query.storeMyGrievances({}, {}, guest)).toThrow();
  });

  it('files an unknown subject area under Other rather than refusing it', async () => {
    const saved = await storeGrievanceService.submit('not-an-id', { ...complaint, category: 'NOPE' as never });
    expect(saved).toMatchObject({ category: 'OTHER', order_no: '' });
    expect(alerted.mock.calls[0][0].lines).toContain('Order: not given');
  });

  it('saves the complaint even when the email cannot go, and leaves it unacknowledged', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    mailed.mockRejectedValueOnce(new Error('provider down'));
    expect((await storeGrievanceService.submit(null, complaint)).acknowledged_at).toBeNull();
    expect(warn).toHaveBeenCalledWith('store-grievance', 'acknowledge', expect.objectContaining({ msg: 'acknowledgement email failed' }));
    mailed.mockResolvedValueOnce({ skipped: true });
    expect((await storeGrievanceService.submit(null, complaint)).acknowledged_at).toBeNull();
    expect((await storeGrievanceService.submit(null, complaint)).acknowledged_at).not.toBeNull();
  });
});

describe('answering a complaint', () => {
  const update = (id: string, input: object) => storeLegalResolvers.Mutation.storeUpdateGrievance({}, { id, input }, storeStaff);

  it('emails each move, keeps the history, and will not close one without a reason', async () => {
    const { id, grievance_no } = await storeGrievanceService.submit(null, complaint);
    await expect(update(id, { status: 'REJECTED' })).rejects.toThrow('Write what was decided and why');
    await expect(update(id, { status: 'NOPE' })).rejects.toThrow('Unknown grievance status');

    await update(id, { status: 'IN_REVIEW', resolution: 'staff note' });
    expect(await storeGrievanceService.track(grievance_no, complaint.email)).toMatchObject({ status: 'IN_REVIEW', resolution: '' });

    const closed = await update(id, { status: 'RESOLVED', resolution: 'Replacement sent.' });
    expect(closed.resolved_at).not.toBeNull();
    expect(closed.history.map((event) => event.status)).toEqual(['RECEIVED', 'IN_REVIEW', 'RESOLVED']);
    const again = await update(id, { status: 'REJECTED' });
    expect(again.resolved_at).toBe(closed.resolved_at);
    expect(await storeLegalResolvers.Query.storeTrackGrievance({}, { grievance_no: grievance_no.toLowerCase(), email: ' AARAV@example.test' })).toMatchObject({
      status: 'REJECTED',
      resolution: 'Replacement sent.',
    });

    mailed.mockClear();
    await update(id, { resolution: 'Replacement delivered.' });
    expect(mailed).not.toHaveBeenCalled();
    expect((await update(id, { status: 'RECEIVED' })).resolved_at).toBeNull();
    // Back to Received is a correction by staff: there is nothing to tell the shopper.
    expect(mailed).not.toHaveBeenCalled();
  });

  it('sends the store template for each status with the reason in it', async () => {
    const { id } = await storeGrievanceService.submit(null, complaint);
    mailed.mockClear();
    await update(id, { status: 'IN_REVIEW' });
    await update(id, { status: 'RESOLVED', resolution: 'Refunded.' });
    await update(id, { status: 'REJECTED', resolution: 'Outside the policy.' });
    expect(mailed.mock.calls.map(([mail]) => [mail.template, mail.vars.resolution])).toEqual([
      ['store-grievance-in-review', '—'],
      ['store-grievance-resolved', 'Refunded.'],
      ['store-grievance-rejected', 'Outside the policy.'],
    ]);
  });

  it('keeps the decision when its email fails', async () => {
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);
    const { id } = await storeGrievanceService.submit(null, complaint);
    mailed.mockRejectedValueOnce(new Error('provider down'));
    await update(id, { status: 'RESOLVED', resolution: 'Refunded.' });
    expect(await storeLegalResolvers.Query.storeGrievance({}, { id }, storeStaff)).toMatchObject({ status: 'RESOLVED' });
    expect(warn).toHaveBeenCalledWith('store-grievance', 'updateStatus', expect.objectContaining({ msg: 'status email failed' }));
  });

  it('hides who handled a complaint nobody has picked up', async () => {
    expect(await storeLegalResolvers.StoreGrievance.handled_by_name({})).toBe('');
  });

  it('says so when there is no such complaint', async () => {
    const missing = new Types.ObjectId().toHexString();
    await expect(update('nope', {})).rejects.toThrow('Invalid grievance id');
    await expect(update(missing, {})).rejects.toThrow('Grievance not found');
    await expect(storeGrievanceService.getById('nope')).rejects.toThrow('Invalid grievance id');
    expect(await storeGrievanceService.getById(missing)).toBeNull();
  });

  it('names who handled it, and nobody when nobody has', async () => {
    const user = await UserModel.create({ auth: { email: 'staff@example.test' }, profile: { first_name: 'Neha', last_name: 'Rao' } } as never);
    expect(await storeLegalResolvers.StoreGrievance.handled_by_name({ handled_by: user._id })).toContain('Neha');
    expect(await storeLegalResolvers.StoreGrievanceEvent.by_name({ by: null })).toBe('');
    expect(await grievanceResolvers.GrievanceEvent.by_name({ by: user._id })).toContain('Neha');
    expect(await grievanceResolvers.GrievanceEvent.by_name({ by: null })).toBe('');
  });

  it("answers Duncit's own grievances from Duncit's desk, to the person who raised them", async () => {
    const member = makeContext({});
    const raised = await grievanceResolvers.Mutation.submitGrievance({}, { input: complaint }, member);
    expect(await grievanceResolvers.Query.myGrievances({}, {}, member)).toEqual([expect.objectContaining({ grievance_no: raised.grievance_no })]);
    expect(
      await grievanceResolvers.Query.trackGrievance({}, { grievance_no: raised.grievance_no, email: complaint.email })
    ).toMatchObject({ status: 'RECEIVED' });
    mailed.mockClear();
    await grievanceResolvers.Mutation.updateGrievanceStatus({}, { id: raised.id, input: { status: 'RESOLVED', resolution: 'Done.' } }, legalStaff);
    await grievanceResolvers.Mutation.updateGrievanceStatus({}, { id: raised.id, input: { status: 'RECEIVED' } }, legalStaff);
    expect(mailed.mock.calls.map(([mail]) => mail.template)).toEqual(['grievance-resolved']);
  });
});

describe('the clock', () => {
  it('counts open complaints past the limit as overdue', async () => {
    const late = await storeGrievanceService.submit(null, complaint);
    const closed = await storeGrievanceService.submit(null, complaint);
    await age(StoreGrievanceModel, late.id, 29 * DAY);
    await age(StoreGrievanceModel, closed.id, 29 * DAY, { status: 'RESOLVED' });
    expect(await storeLegalResolvers.Query.storeGrievanceStats({}, {}, storeStaff)).toEqual({
      total: 2,
      overdue: 1,
      by_status: [
        { status: 'RECEIVED', count: 1 },
        { status: 'IN_REVIEW', count: 0 },
        { status: 'RESOLVED', count: 1 },
        { status: 'REJECTED', count: 0 },
      ],
    });
  });

  it('sends a missed acknowledgement again and warns staff once, each on its own desk', async () => {
    const info = jest.spyOn(logs.server, 'info').mockImplementation(() => undefined);
    mailed.mockResolvedValue({ skipped: true });
    const missed = await storeGrievanceService.submit(null, complaint);
    const near = await storeGrievanceService.submit(null, complaint);
    const old = await grievanceService.submit(null, complaint);
    await age(StoreGrievanceModel, missed.id, 60 * 60_000);
    await age(StoreGrievanceModel, near.id, 24 * DAY);
    await age(GrievanceTicketModel, old.id, 11 * DAY);
    mailed.mockResolvedValue({ skipped: false });
    mailed.mockClear();
    alerted.mockClear();

    await runRedressSweep();
    // The one a week past is staff's to answer by hand; only the recent one is sent again.
    expect(mailed.mock.calls.map(([mail]) => mail.vars.grievance_no)).toEqual([missed.grievance_no]);
    expect(alerted.mock.calls.map(([alert]) => [alert.desk, alert.title])).toEqual([
      ['LEGAL', '1 grievance(s) close to the legal time limit'],
      ['STORE', '1 store complaint(s) close to the legal time limit'],
    ]);
    expect(info).toHaveBeenCalledWith('store-grievance', 'sweep', { acknowledged: 1, due: 1 });

    alerted.mockClear();
    mailed.mockClear();
    await runRedressSweep();
    expect(alerted).not.toHaveBeenCalled();
    expect(mailed).not.toHaveBeenCalled();
  });

  it("goes on to the store's queue when Duncit's fails", async () => {
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    jest.spyOn(grievanceService, 'sweep').mockRejectedValueOnce(new Error('db down'));
    const store = jest.spyOn(storeGrievanceService, 'sweep');
    await runRedressSweep();
    expect(error).toHaveBeenCalledWith('grievance', 'sweep', expect.objectContaining({ msg: 'complaint clock sweep failed' }));
    expect(store).toHaveBeenCalledTimes(1);
    // Under test the timers are never started.
    expect(startRedressScheduler()()).toBeUndefined();
  });

  it('reads a grievance from before the history was kept', async () => {
    const saved = await grievanceService.submit(null, complaint);
    await GrievanceTicketModel.collection.updateOne({ _id: new Types.ObjectId(saved.id) }, { $unset: { events: '' } });
    const doc = await GrievanceTicketModel.findById(saved.id);
    Object.defineProperty(doc!, 'events', { value: undefined });
    expect(grievanceService.toPub(doc!).history).toEqual([]);
  });
});
