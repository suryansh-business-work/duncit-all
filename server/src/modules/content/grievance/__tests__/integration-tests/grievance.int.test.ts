import { makeContext } from '../../../../../../test/harness';
import { settingsService } from '@modules/platform/settings/settings.service';
import { issueCaptcha } from '@modules/platform/captcha/captcha.service';
import { grievanceService } from '../../grievance.service';
import { sendEmail } from '@services/email/email.service';
import { UserModel } from '@modules/access/user/user.model';
import { grievanceResolvers } from '../../grievance.resolver';
import { GrievanceTicketModel } from '../../grievanceTicket.model';

jest.mock('@services/email/email.service', () => ({
  ...jest.requireActual('@services/email/email.service'),
  sendEmail: jest.fn().mockResolvedValue({ skipped: false }),
}));

jest.mock('@modules/platform/captcha/captcha.image', () => ({
  CAPTCHA_LENGTH: 5,
  generateCaptchaCode: () => 'AB3CD',
  renderCaptchaImage: () => 'image',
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

  it('publishes blanks, not an error, before an officer is named', async () => {
    expect(await Query.grievanceOfficer()).toEqual({ name: '', designation: '', email: '', phone: '', address: '', updated_at: null });
  });

  it('reads a grievance stored before the address and ticket were optional', async () => {
    const { insertedId } = await GrievanceTicketModel.collection.insertOne({ ...complaint, grievance_no: 'GRV-000900', source: 'APP', status: 'RECEIVED', created_at: new Date(), updated_at: new Date() } as never);
    expect(await Query.grievanceTicket({}, { id: String(insertedId) }, legal)).toMatchObject({ address: '', support_ticket_ref: '' });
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

  it('takes a grievance from a visitor who passed the human check, with nobody on the record', async () => {
    const { token } = issueCaptcha();
    const input = { ...complaint, source: 'WEBSITE', captcha_token: token, captcha_answer: 'ab3cd' };
    const saved = await Mutation.submitGrievance({}, { input }, makeContext(null));
    expect(saved.source).toBe('WEBSITE');
    expect((await GrievanceTicketModel.findById(saved.id))?.user_id ?? null).toBeNull();
  });

  it('shows a member their own grievances, and anyone the one they hold the number and email of', async () => {
    const { grievance_no } = await Mutation.submitGrievance({}, { input: complaint }, member);
    expect(await Query.myGrievances({}, {}, member)).toEqual([expect.objectContaining({ grievance_no })]);
    expect(() => Query.myGrievances({}, {}, makeContext(null))).toThrow();
    expect(await Query.trackGrievance({}, { grievance_no, email: complaint.email })).toMatchObject({ grievance_no });
  });

  it('emails the complainant when it moves, but not when it is reopened', async () => {
    const { id, grievance_no } = await Mutation.submitGrievance({}, { input: complaint }, member);
    const mail = sendEmail as jest.Mock;
    mail.mockClear();
    await Mutation.updateGrievanceStatus({}, { id, input: { status: 'IN_REVIEW' } }, legal);
    const closed = await Mutation.updateGrievanceStatus({}, { id, input: { status: 'RESOLVED', resolution: 'Refund sent.' } }, legal);
    await Mutation.updateGrievanceStatus({}, { id, input: { status: 'RECEIVED' } }, legal);
    expect(mail.mock.calls.map(([m]) => [m.template, m.subject, m.vars.resolution])).toEqual([
      ['grievance-in-review', grievance_no, '—'],
      ['grievance-resolved', grievance_no, 'Refund sent.'],
    ]);
    expect(await grievanceResolvers.GrievanceEvent.by_name(closed.events?.at(-1) ?? {})).toBe('');
    expect(await grievanceResolvers.GrievanceEvent.by_name({})).toBe('');
  });

  it('signs the acknowledgement with the brand, or Duncit when none is set', async () => {
    const branding = jest.spyOn(settingsService, 'getBranding').mockResolvedValue({ app_name: 'Brand', logo_url: 'https://x.test/l.svg' } as never);
    await grievanceService.submit(null, complaint as never);
    expect(ack()).toMatchObject({ app_name: 'Brand', logo_url: 'https://x.test/l.svg' });
    branding.mockResolvedValue(null as never);
    await grievanceService.submit(null, complaint as never);
    expect(ack().app_name).toBe('Duncit');
    branding.mockRestore();
  });
});
