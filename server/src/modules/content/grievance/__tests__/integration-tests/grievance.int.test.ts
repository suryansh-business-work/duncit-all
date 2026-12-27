import { makeContext } from '../../../../../../test/harness';
import { sendEmail } from '@services/email/email.service';
import { UserModel } from '@modules/access/user/user.model';
import { grievanceResolvers } from '../../grievance.resolver';
import { GrievanceTicketModel } from '../../grievanceTicket.model';

jest.mock('@services/email/email.service', () => ({
  ...jest.requireActual('@services/email/email.service'),
  sendEmail: jest.fn().mockResolvedValue({ skipped: false }),
}));

const { Query, Mutation, GrievanceTicket } = grievanceResolvers;
const legal = makeContext({ roles: ['LEGAL_MANAGER'] });
const member = makeContext({});
const complaint = {
  name: 'Aarav Sharma',
  email: 'aarav@example.test',
  phone: '9876543210',
  subject: 'Refund not received',
  description: 'The pod was cancelled.',
};
const officer = { name: 'Priya Menon', designation: 'Grievance Officer', email: 'priya@sample.test', phone: '9123456780' };

const ack = () => (sendEmail as jest.Mock).mock.calls.at(-1)[0].vars;

afterEach(async () => {
  await GrievanceTicketModel.deleteMany({});
});

describe("Duncit's grievances", () => {
  it('needs no support ticket: a grievance is accepted on its own', async () => {
    const saved = await Mutation.submitGrievance({}, { input: { ...complaint, source: 'NOPE' } }, member);
    expect(saved).toMatchObject({ support_ticket_ref: '', address: '', source: 'APP', acknowledged_at: expect.any(String) });
    // Fifteen days, the shorter of the two limits that bind Duncit.
    expect(Date.parse(saved.redress_due_at) - Date.parse(saved.created_at)).toBe(15 * 86_400_000);
  });

  it('refuses a visitor who skipped the human check', () => {
    expect(() => Mutation.submitGrievance({}, { input: complaint }, makeContext(null))).toThrow('Please complete the verification below.');
  });

  it('publishes the officer with a designation, and names them in the acknowledgement', async () => {
    await Mutation.submitGrievance({}, { input: complaint }, member);
    expect(ack().officer_block).toBe('');

    expect(await Mutation.saveGrievanceOfficer({}, { input: officer }, legal)).toMatchObject({ ...officer, address: '' });
    expect(await Query.grievanceOfficer()).toMatchObject(officer);
    await Mutation.submitGrievance({}, { input: complaint }, member);
    expect(ack()).toMatchObject({
      officer_block: 'Priya Menon · Grievance Officer · priya@sample.test · 9123456780',
      description: 'The pod was cancelled.',
    });
  });

  it('lets only Legal read the queue, answer it and change the officer', async () => {
    const { id } = await Mutation.submitGrievance({}, { input: complaint }, member);
    expect((await Query.grievanceTicketsTable({}, {}, legal)).total).toBe(1);
    expect(await Query.grievanceTicket({}, { id }, legal)).toMatchObject({ id, subject: 'Refund not received' });
    expect(await Query.grievanceStats({}, {}, legal)).toMatchObject({ total: 1, overdue: 0 });

    for (const attempt of [
      () => Query.grievanceTicketsTable({}, {}, member),
      () => Query.grievanceTicket({}, { id }, member),
      () => Query.grievanceStats({}, {}, member),
      () => Mutation.updateGrievanceStatus({}, { id, input: {} }, member),
      () => Mutation.saveGrievanceOfficer({}, { input: officer }, member),
      () => Mutation.backfillGrievanceIds({}, {}, member),
    ]) {
      expect(attempt).toThrow();
    }
  });

  it('names who handled it', async () => {
    const user = await UserModel.create({ auth: { email: 'legal@example.test' }, profile: { first_name: 'Neha', last_name: 'Rao' } } as never);
    expect(await GrievanceTicket.handled_by_name({ handled_by: user._id })).toContain('Neha');
    expect(await GrievanceTicket.handled_by_name({})).toBe('');
  });

  it('gives a number to a grievance written without one, once', async () => {
    await GrievanceTicketModel.collection.insertOne({ ...complaint, status: 'RECEIVED', created_at: new Date(), updated_at: new Date() } as never);
    expect(await Mutation.backfillGrievanceIds({}, {}, legal)).toEqual({ repaired: 1 });
    expect((await Query.grievanceTicketsTable({}, {}, legal)).rows[0].grievance_no).toMatch(/^GRV-/);
    expect(await Mutation.backfillGrievanceIds({}, {}, legal)).toEqual({ repaired: 0 });
  });
});
