/**
 * The Earn with Duncit website's meeting booking, against a real database:
 * the captcha-gated email code, the booking that spends it exactly once, the
 * three things a booking can be attached to (an existing account, a new one,
 * or a guest), the survey and slot checks that run before the code is spent,
 * and what a guest's row does downstream — notifications to the typed number,
 * the CRM lead, the reminder, and approval linking it to an account.
 * Only the transports, the captcha, the e2e hold and MSG91 are faked.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/platform/otp/otp.delivery', () => ({ deliverOtp: jest.fn() }));
jest.mock('@modules/platform/e2eRun/e2eRun.codes', () => ({ E2E_HELD_REASON: 'held', holdRunAccountCode: jest.fn() }));
jest.mock('@modules/access/commPreference/commPreference.service', () => ({ commPreferenceService: { allowedPhoneMediums: jest.fn() } }));
jest.mock('@modules/platform/msg91/msg91.gateway', () => ({ msg91VerifyOtp: jest.fn(), runtimeMsg91Credentials: jest.fn() }));
jest.mock('@modules/platform/captcha/captcha.service', () => ({ assertCaptcha: jest.fn() }));
jest.mock('@services/notify/notify.service', () => {
  const mocked = {
    notifyEvent: jest.fn().mockResolvedValue({ wa: { ok: true }, mail: { ok: true } }),
    notifyEach: jest.fn().mockResolvedValue([]),
  };
  // The fire-and-forget door sends the same event, so one mock records both.
  return { ...mocked, notifyLater: mocked.notifyEvent };
});
jest.mock('@modules/platform/whatsapp/whatsapp.service', () => ({ whatsappService: { send: jest.fn().mockResolvedValue({ ok: true }) } }));
// Every sender, read off the real module (see user.int.test.ts for why).
jest.mock('@services/email/email.service', () => {
  const actual = jest.requireActual('@services/email/email.service');
  return Object.fromEntries(Object.entries(actual).map(([k, v]) => [k, typeof v === 'function' ? jest.fn().mockResolvedValue({}) : v]));
});

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { commPreferenceService } from '@modules/access/commPreference/commPreference.service';
import { whatsappAuthService } from '@modules/access/auth-whatsapp/auth-whatsapp.service';
import { UserModel } from '@modules/access/user/user.model';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { NotificationModel } from '@modules/engagement/notification/notification.model';
import { assertCaptcha } from '@modules/platform/captcha/captcha.service';
import { holdRunAccountCode } from '@modules/platform/e2eRun/e2eRun.codes';
import { runtimeMsg91Credentials } from '@modules/platform/msg91/msg91.gateway';
import { deliverOtp } from '@modules/platform/otp/otp.delivery';
import { HostModel } from '@modules/venues/host/host.model';
import { sendEmail, sendMeetingCancelledEmail } from '@services/email/email.service';
import { notifyEvent } from '@services/notify/notify.service';
import { logs } from '@observability/log';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { earnMeetingOtp } from '../../earnMeeting.otp';
import { earnMeetingResolvers } from '../../earnMeeting.resolver';
import { leadSurveyService } from '../../leadSurvey.service';
import { LeadSurveyEntryModel } from '../../leadSurveyEntry.model';
import { MeetingModel } from '../../meeting.model';
import { meetingResolvers } from '../../meeting.resolver';
import { runMeetingReminders } from '../../meeting.reminder';
import { meetingService } from '../../meeting.service';
import { surveyResolvers } from '../../survey.resolver';
import { surveyService } from '../../survey.service';
import type { SurveyKind } from '../../survey.model';

const deliver = deliverOtp as jest.Mock;
const notify = notifyEvent as jest.Mock;
const lastCode = () => deliver.mock.calls.at(-1)?.[0].code as string;
const sent = (medium: string) => ({ medium, status: 'SENT', reason: '' });
const anon = { user: null } as unknown as GraphQLContext;
const { Mutation } = earnMeetingResolvers;

const SUPER = new Types.ObjectId().toString();
const CAT = new Types.ObjectId().toString();
const SUB = new Types.ObjectId().toString();
const PHONE = { phone_extension: '+91', phone_number: '9876543210' };

jest.setTimeout(60_000);

/** A value the test expects to exist: fails with a clear message when it does not. */
function present<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`expected ${what} to exist`);
  return value;
}

/** Mails a code to `email`, types it, and returns the email grant. */
async function proveEmail(email = 'asha@example.com', name = 'Asha Rao') {
  await earnMeetingOtp.requestEmail({ name, email }, null);
  return (await earnMeetingOtp.verifyEmail({ email, code: lastCode() })).token;
}

/** The free slots the website shows, as the public query serves them. */
async function freeSlots(kind: SurveyKind = 'HOST') {
  const slots = await meetingResolvers.Query.meetingSlots(null, { kind }, anon);
  return slots.filter((s) => s.available).map((s) => s.start_at);
}

/** A host survey with a section, a required text, a required single choice, a required multi choice and an optional text left blank. */
async function hostSurvey() {
  const survey = await surveyService.create({
    kind: 'HOST',
    super_category_id: SUPER,
    questions: [
      { type: 'SECTION', label: 'About you' },
      { type: 'TEXT', label: 'What do you run?', required: true },
      { type: 'MCQ', label: 'Group size', options: ['Small', 'Big'], required: true },
      { type: 'MCQ', label: 'Days', options: ['Sat', 'Sun'], multi: true, required: true },
      { type: 'TEXT', label: 'Anything else?' },
    ],
  });
  const created = present(survey, 'the survey');
  const [, text, size, days] = created.questions;
  return { id: created.id, text: text.qid, size: size.qid, days: days.qid };
}

const base = async (overrides: Record<string, unknown> = {}) => ({
  kind: 'HOST',
  email_token: 'email_token' in overrides ? overrides.email_token : await proveEmail(),
  name: 'Asha Rao',
  ...PHONE,
  requested_at: (await freeSlots())[0],
  ...overrides,
});

async function hostAnswers() {
  const q = await hostSurvey();
  return {
    q,
    fields: {
      super_category_id: SUPER,
      category_id: CAT,
      sub_category_id: SUB,
      survey_id: q.id,
      answers: [
        { qid: q.text, value: 'Pottery evenings' },
        { qid: q.size, value: 'Small' },
        { qid: q.days, values: ['Sat', 'Sun'] },
      ],
    },
  };
}

/** A WhatsApp number that answered its signup code, minted through the real door. */
async function provenWhatsApp() {
  await whatsappAuthService.requestSignupOtp(PHONE.phone_extension, PHONE.phone_number, 'asha@example.com');
  return (await whatsappAuthService.verifySignupOtp(PHONE.phone_extension, PHONE.phone_number, lastCode())).whatsapp_token;
}

beforeEach(() => {
  jest.clearAllMocks();
  (holdRunAccountCode as jest.Mock).mockResolvedValue(false);
  deliver.mockImplementation(({ medium }: { medium: string }) => Promise.resolve(sent(medium)));
  (commPreferenceService.allowedPhoneMediums as jest.Mock).mockImplementation((_n: string, m: string[]) => Promise.resolve(m));
  (runtimeMsg91Credentials as jest.Mock).mockResolvedValue(null);
});

describe('the email code', () => {
  it('asks a signed-out visitor for the captcha before anything is sent', () => {
    (assertCaptcha as jest.Mock).mockImplementationOnce(() => {
      throw new Error('Solve the captcha');
    });
    expect(() => Mutation.requestEarnMeetingEmailOtp(null, { input: { name: 'Asha Rao', email: 'a@example.com', captcha_token: 'tok', captcha_answer: 'x' } }, anon)).toThrow(
      'Solve the captcha'
    );
    expect(() => Mutation.requestEarnMeetingEmailOtp(null, { input: { name: 'Asha Rao', email: 'a@example.com' } }, anon)).toThrow(
      'Please complete the verification below.'
    );
    expect(deliver).not.toHaveBeenCalled();
  });

  it('mails the code to the lower-cased mailbox under its own purpose and says it was sent', async () => {
    const input = { name: ' Asha Rao ', email: ' Asha@Example.COM ', captcha_token: 'tok', captcha_answer: 'x' };
    const result = await Mutation.requestEarnMeetingEmailOtp(null, { input }, anon);
    expect(result).toMatchObject({ sent: true, test_code: null, expires_in_minutes: expect.any(Number) });
    expect(deliver).toHaveBeenCalledWith(expect.objectContaining({ medium: 'EMAIL', email: 'asha@example.com', recipient_name: 'Asha Rao', purpose: 'EARN_MEETING_EMAIL' }));
    // A signed-in member skips the captcha; the send is filed under them.
    const member = { user: { id: new Types.ObjectId().toString() } } as unknown as GraphQLContext;
    await expect(Mutation.requestEarnMeetingEmailOtp(null, { input: { name: 'Asha Rao', email: 'member@example.com' } }, member)).resolves.toMatchObject({ sent: true });
    expect(assertCaptcha).toHaveBeenCalledTimes(1);
  });

  it('echoes the code only while no mailer is configured, and reports a refusing one', async () => {
    deliver.mockResolvedValueOnce({ medium: 'EMAIL', status: 'STUBBED', reason: 'no mailer' });
    const stubbed = await earnMeetingOtp.requestEmail({ name: 'Asha Rao', email: 'stub@example.com' }, null);
    expect(stubbed.sent).toBe(false);
    expect(stubbed.test_code).toMatch(/^\d{6}$/);

    deliver.mockResolvedValueOnce({ medium: 'EMAIL', status: 'FAILED', reason: 'Mailbox full' });
    await expect(earnMeetingOtp.requestEmail({ name: 'Asha Rao', email: 'full@example.com' }, null)).rejects.toMatchObject({
      message: 'We could not send the code to your email address. Mailbox full',
      extensions: { code: 'SERVICE_UNAVAILABLE' },
    });
    deliver.mockResolvedValueOnce({ medium: 'EMAIL', status: 'FAILED' });
    await expect(earnMeetingOtp.requestEmail({ name: 'Asha Rao', email: 'none@example.com' }, null)).rejects.toThrow('Please try again.');
  });

  it('refuses a bad name or address before anything is sent', async () => {
    await expect(earnMeetingOtp.requestEmail({ name: 'A', email: 'a@example.com' }, null)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(earnMeetingOtp.requestEmail({ name: 'Asha', email: 'nope' }, null)).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    expect(deliver).not.toHaveBeenCalled();
  });

  it('turns a right code into a grant, and says whether an account already holds the address', async () => {
    await earnMeetingOtp.requestEmail({ name: 'Asha Rao', email: 'asha@example.com' }, null);
    const wrong = lastCode() === '000000' ? '111111' : '000000';
    await expect(Mutation.verifyEarnMeetingEmailOtp(null, { input: { email: 'asha@example.com', code: wrong } })).rejects.toThrow(/Incorrect code/);
    await expect(Mutation.verifyEarnMeetingEmailOtp(null, { input: { email: 'asha@example.com', code: lastCode() } })).resolves.toEqual({
      token: expect.any(String),
      has_account: false,
    });

    await UserModel.create({ auth: { email: 'held@example.com' }, profile: { first_name: 'Held' } });
    await earnMeetingOtp.requestEmail({ name: 'Held One', email: 'held@example.com' }, null);
    await expect(earnMeetingOtp.verifyEmail({ email: 'held@example.com', code: lastCode() })).resolves.toMatchObject({ has_account: true });
  });
});

describe('booking as a guest', () => {
  it('books the interview with the proved email, keeps the answers on the row and raises the CRM lead', async () => {
    const { fields } = await hostAnswers();
    const input = await base(fields);
    const { meeting, booked_as } = await Mutation.bookEarnMeeting(null, { input });

    expect(booked_as).toBe('GUEST');
    expect(meeting).toMatchObject({
      kind: 'HOST',
      user_id: null,
      is_guest: true,
      source: 'WEBSITE',
      user_name: 'Asha Rao',
      user_email: 'asha@example.com',
      contact_phone: '+91 9876543210',
      requested_at: input.requested_at,
      guest_survey_answers: [
        { qid: fields.answers[0].qid, label: 'What do you run?', answer: 'Pottery evenings' },
        { qid: fields.answers[1].qid, label: 'Group size', answer: 'Small' },
        { qid: fields.answers[2].qid, label: 'Days', answer: 'Sat, Sun' },
      ],
    });
    const booked = present(meeting, 'the meeting');
    expect(booked.request_no).toMatch(/^DUN-HOST-\d{6}$/);
    const row = present(await MeetingModel.findById(booked.id).lean(), 'the meeting row');
    expect(row.guest).toEqual({ name: 'Asha Rao', email: 'asha@example.com', ...PHONE });

    const lead = present(await HostLeadModel.findOne({ 'contacts.email': 'asha@example.com' }).lean(), 'the host lead');
    expect(lead).toMatchObject({ lead_source: 'Website Onboarding', host_name: 'Asha Rao' });
    expect(lead.contacts[0]).toMatchObject({ mobile_number: '9876543210', whatsapp_number: '9876543210' });
    expect(String(lead.super_category_id)).toBe(SUPER);
    const entry = present(await LeadSurveyEntryModel.findOne({ lead_id: lead._id }).lean(), 'the survey entry');
    expect(entry).toMatchObject({ source: 'APP', filled: true, submitted_by: 'website' });
    expect(entry.answers.map((a) => a.value)).toEqual(['Pottery evenings', 'Small', 'Sat, Sun']);

    // Booked: the typed number gets the WhatsApp, the proved address the mail.
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'HOST_ONBOARDING_BOOKED', destination: '+919876543210', email: 'asha@example.com', user: undefined })
    );
    // The code is spent: the same proof books nothing twice.
    await expect(Mutation.bookEarnMeeting(null, { input })).rejects.toThrow();
  });

  it('raises a venue lead with no survey, taxonomy or city to go on', async () => {
    const { booked_as } = await Mutation.bookEarnMeeting(null, { input: await base({ kind: 'VENUE', requested_at: (await freeSlots('VENUE'))[0] }) });
    expect(booked_as).toBe('GUEST');
    const lead = present(await VenueLeadModel.findOne({ 'contacts.email': 'asha@example.com' }).lean(), 'the venue lead');
    expect(lead).toMatchObject({ venue_name: "Asha Rao's venue", city: 'Not provided', category_ids: [], super_category_id: null });
    expect(await LeadSurveyEntryModel.countDocuments({ lead_id: lead._id })).toBe(0);
  });

  it('books a club admin or a freelancer with no CRM lead behind them', async () => {
    const club = await Mutation.bookEarnMeeting(null, { input: await base({ kind: 'CLUB_ADMIN' }) });
    expect(club.meeting?.request_no).toMatch(/^DUN-/);
    const freelancer = await Mutation.bookEarnMeeting(null, {
      input: await base({ kind: 'FREELANCER', email_token: await proveEmail('fr@example.com'), requested_at: (await freeSlots())[1] }),
    });
    expect(freelancer.meeting?.request_no).toMatch(/^DUN-FRL-\d{6}$/);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ event: 'FREELANCER_ONBOARDING_BOOKED' }));
    expect(await HostLeadModel.countDocuments({})).toBe(0);
  });

  it('blocks a second guest booking of the same kind while the first is active', async () => {
    await Mutation.bookEarnMeeting(null, { input: await base({ kind: 'CLUB_ADMIN' }) });
    const again = await base({ kind: 'CLUB_ADMIN', requested_at: (await freeSlots())[1] });
    await expect(Mutation.bookEarnMeeting(null, { input: again })).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    // Refused before the code was spent, so a different kind still books with it.
    await expect(Mutation.bookEarnMeeting(null, { input: { ...again, kind: 'FREELANCER' } })).resolves.toMatchObject({ booked_as: 'GUEST' });
  });
});

describe('booking for an account', () => {
  it('joins the account that already holds the proved email, survey first', async () => {
    const user = await UserModel.create({ auth: { email: 'asha@example.com' }, profile: { first_name: 'Asha', last_name: 'Rao' } });
    const { q, fields } = await hostAnswers();
    const { meeting, booked_as } = await Mutation.bookEarnMeeting(null, { input: await base(fields) });

    expect(booked_as).toBe('ACCOUNT');
    expect(meeting).toMatchObject({ user_id: String(user._id), is_guest: false, source: 'WEBSITE', guest_survey_answers: [] });
    const response = await surveyService.myResponse(String(user._id), q.id);
    expect(present(response, 'the survey response').answers.map((a) => a.value ?? a.values)).toEqual(['Pottery evenings', 'Small', ['Sat', 'Sun']]);
    const lead = await HostLeadModel.findOne({ 'contacts.email': 'asha@example.com' }).lean();
    expect(lead?.lead_source).toBe('App Onboarding');
  });

  it('creates the account when the visitor switches it on, verified and with no password', async () => {
    const whatsapp_token = await provenWhatsApp();
    const { meeting, booked_as } = await Mutation.bookEarnMeeting(null, {
      input: await base({ kind: 'CLUB_ADMIN', create_account: true, whatsapp_token, age_confirmed: true, accepted_policy_ids: [], marketing_opt_in: false }),
    });

    expect(booked_as).toBe('NEW_ACCOUNT');
    const user = present(await UserModel.findOne({ 'auth.email': 'asha@example.com' }).select('+auth.password').lean(), 'the new account');
    expect(user.auth).toMatchObject({ is_email_verified: true });
    expect(user.auth?.password).toBeUndefined();
    expect(user.profile).toMatchObject({ first_name: 'Asha', last_name: 'Rao' });
    expect(user.communication?.whatsapp).toMatchObject({ number: '9876543210', extension: '+91' });
    expect(meeting).toMatchObject({ user_id: String(user._id), is_guest: false });
    expect(whatsappService.send).toHaveBeenCalledWith(expect.objectContaining({ event: 'USER_WELCOME' }));
  });

  it('keeps the email code usable when the account cannot be created', async () => {
    const input = await base({ kind: 'CLUB_ADMIN', create_account: true, age_confirmed: true });
    await expect(Mutation.bookEarnMeeting(null, { input })).rejects.toThrow('Verify your WhatsApp number to create your account');
    const whatsapp_token = await provenWhatsApp();
    await expect(Mutation.bookEarnMeeting(null, { input: { ...input, whatsapp_token, age_confirmed: false } })).rejects.toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    expect(await UserModel.countDocuments({ 'auth.email': 'asha@example.com' })).toBe(0);
    await expect(Mutation.bookEarnMeeting(null, { input: { ...input, create_account: false } })).resolves.toMatchObject({ booked_as: 'GUEST' });
  });
});

describe('the CRM lead an app booking raises', () => {
  it('names it from the email when the profile has no name, and a placeholder when there is neither', async () => {
    // Older accounts can lack a profile name; written raw because today's schema requires one.
    const { insertedId: mailOnly } = await UserModel.collection.insertOne({ auth: { email: 'noname@example.com' }, profile: {} } as never);
    const { insertedId: phoneOnly } = await UserModel.collection.insertOne({ auth: { phone: { number: '9000000002', extension: '+91' } }, profile: {} } as never);
    const [first, second] = await freeSlots();
    await meetingService.request(String(mailOnly), 'HOST', { requested_at: first, contact_phone: '9000000003' });
    await meetingService.request(String(phoneOnly), 'HOST', { requested_at: second, contact_phone: '9000000002' });
    const names = (await HostLeadModel.find({}).lean()).map((lead) => lead.host_name).sort();
    expect(names).toEqual(['Onboarding user', 'noname@example.com']);
  });
});

describe('what the booking checks before the code is spent', () => {
  it('holds the answers to the survey the apps would show', async () => {
    const { q, fields } = await hostAnswers();
    const input = await base(fields);
    const book = (patch: Record<string, unknown>) => Mutation.bookEarnMeeting(null, { input: { ...input, ...patch } });

    await expect(book({ survey_id: new Types.ObjectId().toString() })).rejects.toThrow('The survey changed while you were filling it in');
    await expect(book({ answers: [...fields.answers, { qid: 'ghost', value: 'x' }] })).rejects.toThrow('The survey changed while you were filling it in');
    await expect(book({ answers: [fields.answers[0], { qid: q.size, value: 'Huge' }] })).rejects.toThrow('Pick one of the listed options for: Group size');
    await expect(book({ answers: [...fields.answers.slice(0, 2), { qid: q.days, values: ['Mon'] }] })).rejects.toThrow('Pick one of the listed options for: Days');
    await expect(book({ answers: [{ qid: q.size, value: 'Big' }, { qid: q.text, value: '   ' }] })).rejects.toThrow('This field is required: What do you run?');
    await expect(book({ answers: undefined })).rejects.toThrow('This field is required: What do you run?');
    await expect(book({ answers: [{ qid: q.text, value: 'Pottery' }] })).rejects.toThrow('This field is required: Group size');
    const textAndSize = [{ qid: q.text, value: 'Pottery' }, { qid: q.size, value: 'Big' }];
    await expect(book({ answers: [...textAndSize, { qid: q.days, values: [] }] })).rejects.toThrow('This field is required: Days');
    // Every refusal above left the code unspent.
    await expect(book({ answers: [...textAndSize, { qid: q.days, values: ['Sun'] }] })).resolves.toMatchObject({ booked_as: 'GUEST' });
  });

  it('takes only a slot the page offered that is still free', async () => {
    const input = await base({ kind: 'CLUB_ADMIN' });
    await expect(Mutation.bookEarnMeeting(null, { input: { ...input, requested_at: 'next tuesday' } })).rejects.toThrow('Pick a meeting slot');
    await expect(Mutation.bookEarnMeeting(null, { input: { ...input, requested_at: '2020-01-01T10:00:00.000Z' } })).rejects.toMatchObject({
      extensions: { code: 'CONFLICT' },
    });
    await Mutation.bookEarnMeeting(null, { input });
    const other = await base({ kind: 'FREELANCER', email_token: await proveEmail('b@example.com'), requested_at: input.requested_at });
    await expect(Mutation.bookEarnMeeting(null, { input: other })).rejects.toThrow('That slot is no longer free');
  });

  it('refuses a missing field and a proof it never issued', async () => {
    const input = await base({ kind: 'CLUB_ADMIN' });
    await expect(Mutation.bookEarnMeeting(null, { input: { ...input, name: '' } })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(Mutation.bookEarnMeeting(null, { input: { ...input, email_token: 'forged.token' } })).rejects.toThrow();
    expect(await MeetingModel.countDocuments({})).toBe(0);
  });
});

describe('the live contact check the Details step asks', () => {
  const check = (args: Record<string, unknown>, kind: SurveyKind = 'HOST') => earnMeetingResolvers.Query.earnMeetingContactCheck(null, { kind, ...args });
  const FREE = { email_block: null, phone_block: null };

  it('answers null for a half not asked about, and for a contact free to book with', async () => {
    await expect(check({})).resolves.toEqual(FREE);
    await expect(check({ email: 'new@example.com', ...PHONE })).resolves.toEqual(FREE);
  });

  it("finds a guest's booked call by the email, and by the number when only the email changed, for that kind alone", async () => {
    await Mutation.bookEarnMeeting(null, { input: await base() });
    await expect(check({ email: ' ASHA@Example.com ' })).resolves.toEqual({ email_block: 'ACTIVE_REQUEST', phone_block: null });
    await expect(check({ email: 'other@example.com', phone_extension: '91', phone_number: '98765 43210' })).resolves.toEqual({
      email_block: null,
      phone_block: 'ACTIVE_REQUEST',
    });
    await expect(check({ email: 'asha@example.com', ...PHONE }, 'VENUE')).resolves.toEqual(FREE);
  });

  it("reads an account's history through its email and its number: booked, then in process, then onboarded", async () => {
    const user = await UserModel.create({
      auth: { email: 'acc@example.com', phone: { number: '9000000001', extension: '+91' } },
      profile: { first_name: 'Asha' },
    });
    const both = { email: 'acc@example.com', phone_extension: '+91', phone_number: '9000000001' };
    const meeting = await meetingService.request(String(user._id), 'CLUB_ADMIN', { requested_at: (await freeSlots())[0], contact_phone: '9000000001' });
    await expect(check(both, 'CLUB_ADMIN')).resolves.toEqual({ email_block: 'ACTIVE_REQUEST', phone_block: 'ACTIVE_REQUEST' });
    const id = present(meeting, 'the meeting').id;
    await meetingService.update(id, { status: 'DONE' });
    await expect(check(both, 'CLUB_ADMIN')).resolves.toEqual({ email_block: 'IN_PROCESS', phone_block: 'IN_PROCESS' });
    await meetingService.decide(id, 'APPROVED', 'Great call');
    await expect(check(both, 'CLUB_ADMIN')).resolves.toEqual({ email_block: 'ONBOARDED', phone_block: 'ONBOARDED' });
  });

  it('falls through to the guest rows when the account holding the number has no call of its own', async () => {
    await UserModel.create({ auth: { email: 'holder@example.com', phone: { number: PHONE.phone_number, extension: PHONE.phone_extension } }, profile: { first_name: 'Asha' } });
    await Mutation.bookEarnMeeting(null, { input: await base({ email_token: await proveEmail('guest@example.com') }) });
    await expect(check({ ...PHONE })).resolves.toEqual({ email_block: null, phone_block: 'ACTIVE_REQUEST' });
  });

  it('refuses a malformed email or number rather than calling it free', async () => {
    await expect(check({ email: 'not-an-email' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    await expect(check({ phone_extension: '+91', phone_number: '12' })).rejects.toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('is asked again by the booking, which names the field and keeps the email code unspent', async () => {
    await Mutation.bookEarnMeeting(null, { input: await base() });
    const sameNumber = await base({ email_token: await proveEmail('new@example.com'), requested_at: (await freeSlots())[1] });
    await expect(Mutation.bookEarnMeeting(null, { input: sameNumber })).rejects.toMatchObject({
      message: 'You already have an active meeting request — reschedule or cancel it first.',
      extensions: { code: 'CONFLICT', field: 'phone_number', block: 'ACTIVE_REQUEST' },
    });
    const sameEmail = await base({ phone_number: '9000000007', requested_at: (await freeSlots())[1] });
    await expect(Mutation.bookEarnMeeting(null, { input: sameEmail })).rejects.toMatchObject({ extensions: { code: 'CONFLICT', field: 'email' } });
    await expect(Mutation.bookEarnMeeting(null, { input: { ...sameNumber, phone_number: '9000000008' } })).resolves.toMatchObject({ booked_as: 'GUEST' });
  });
});

describe('a guest meeting downstream', () => {
  async function guestMeeting(kind: SurveyKind = 'HOST', email = 'asha@example.com') {
    const { meeting } = await Mutation.bookEarnMeeting(null, { input: await base({ kind, email_token: await proveEmail(email) }) });
    notify.mockClear();
    return present(meeting, 'the guest meeting').id;
  }

  it('tells the typed number and proved address when staff schedule, reject or cancel it', async () => {
    const id = await guestMeeting();
    await meetingService.update(id, { status: 'SCHEDULED', scheduled_at: (await freeSlots())[2], meeting_link: 'https://meet.example/x' });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ event: 'HOST_ONBOARDING_INTERVIEW', destination: '+919876543210', email: 'asha@example.com' }));
    await meetingService.cancelByStaff(id, 'We are not onboarding in your city yet');
    expect(sendMeetingCancelledEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'asha@example.com', name: 'Asha Rao' }));
    expect(await NotificationModel.countDocuments({})).toBe(0);
  });

  it('denies without an account, and refuses approval until one holds the proved email', async () => {
    const denied = await guestMeeting('CLUB_ADMIN');
    await meetingService.update(denied, { status: 'DONE' });
    await meetingService.decide(denied, 'DENIED', 'Not this time');
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ event: 'CLUB_ADMIN_ONBOARDING_REJECTED', destination: '+919876543210' }));

    const id = await guestMeeting('HOST', 'host@example.com');
    await meetingService.update(id, { status: 'DONE' });
    await expect(meetingService.decide(id, 'APPROVED', 'Great call')).rejects.toThrow(
      'This applicant booked from the website without a Duncit account. Ask them to sign up with host@example.com, then approve.'
    );
    expect((await MeetingModel.findById(id).lean())?.approval_status).toBe('NONE');

    const user = await UserModel.create({ auth: { email: 'host@example.com' }, profile: { first_name: 'Asha' } });
    const approved = await meetingService.decide(id, 'APPROVED', 'Great call');
    expect(approved).toMatchObject({ user_id: String(user._id), is_guest: false, approval_status: 'APPROVED' });
    const host = present(await HostModel.findOne({ user_id: user._id }).lean(), 'the drafted host');
    // Linked now, so the row reports the drafted host's status like any app booking.
    await expect(meetingResolvers.OnboardingMeeting.onboarded_status({ user_id: String(user._id), kind: 'HOST' })).resolves.toBe(host.status);
  });

  it('clears a freelancer interview with its own message and treats it as onboarded', async () => {
    const user = await UserModel.create({ auth: { email: 'asha@example.com' }, profile: { first_name: 'Asha' } });
    const id = await guestMeeting('FREELANCER');
    await meetingService.update(id, { status: 'DONE' });
    await meetingService.decide(id, 'APPROVED', 'Strong portfolio');
    const note = await NotificationModel.findOne({ target_user_ids: user._id }).sort({ created_at: -1 }).lean();
    expect(note).toMatchObject({ title: 'Onboarding interview cleared', body: expect.stringContaining('set up your freelancer profile') });
    await expect(meetingService.request(String(user._id), 'FREELANCER', { requested_at: (await freeSlots())[3], contact_phone: '9000000009' })).rejects.toThrow(
      'You are already onboarded.'
    );
  });

  it('still books when the CRM lead cannot be written, and logs why', async () => {
    jest.spyOn(leadSurveyService, 'syncFromGuest').mockRejectedValueOnce(new Error('crm down'));
    const { booked_as, meeting } = await Mutation.bookEarnMeeting(null, { input: await base() });
    expect(booked_as).toBe('GUEST');
    expect(await MeetingModel.exists({ _id: meeting?.id })).toBeTruthy();
    expect(logs.server.error).toHaveBeenCalledWith('meeting.requestAsGuest', 'syncFromGuest', expect.objectContaining({ kind: 'HOST' }));
  });

  it('reminds an account on its own contact details, even when the row began as a guest booking', async () => {
    const withMail = await UserModel.create({ auth: { email: 'linked@example.com' }, profile: { first_name: 'Linked', last_name: 'Rao' } });
    const phoneOnly = await UserModel.create({ auth: { phone: { number: '9000000001', extension: '+91' } }, profile: { first_name: 'Phone' } });
    const gone = new Types.ObjectId();
    const at = new Date(Date.now() + 2 * 60 * 60_000 - 5 * 60_000);
    const row = (user_id: unknown, extra: Record<string, unknown> = {}) =>
      MeetingModel.create({ kind: 'HOST', user_id, requested_at: at, scheduled_at: at, status: 'SCHEDULED', ...extra });
    await row(withMail._id, { guest: { name: 'Asha Rao', email: 'asha@example.com', ...PHONE }, source: 'WEBSITE' });
    await row(phoneOnly._id);
    await row(gone);
    await runMeetingReminders(Date.now());

    const mails = (sendEmail as jest.Mock).mock.calls.map(([opts]) => opts.to);
    expect(mails).toEqual(['linked@example.com']);
    const sends = (whatsappService.send as jest.Mock).mock.calls.map(([opts]) => opts);
    expect(sends).toHaveLength(3);
    expect(sends.find((o) => o.name === 'Linked Rao')).toMatchObject({ destination: null, user: expect.objectContaining({ _id: withMail._id }) });
    expect(sends.find((o) => o.name === 'Phone')).toMatchObject({ destination: null, user: expect.objectContaining({ _id: phoneOnly._id }) });
    // An account deleted since booking: nobody to address, so the generic greeting.
    expect(sends.find((o) => o.user === null)).toMatchObject({ name: 'there', destination: null });
  });

  it('reminds a guest on the typed number and proved address', async () => {
    const id = await guestMeeting('CLUB_ADMIN');
    const at = new Date(Date.now() + 2 * 60 * 60_000 - 5 * 60_000);
    await MeetingModel.updateOne({ _id: id }, { status: 'SCHEDULED', scheduled_at: at });
    await runMeetingReminders(Date.now());
    expect(sendEmail).toHaveBeenCalledWith(expect.objectContaining({ to: 'asha@example.com', template: 'meeting-reminder' }));
    expect(whatsappService.send).toHaveBeenCalledWith(
      expect.objectContaining({ event: 'CLUB_ADMIN_ONBOARDING_REMINDER', destination: '+919876543210', user: null, name: 'Asha Rao' })
    );
  });

  it('lists with the guest’s own name, a public slot grid and no onboarded status', async () => {
    const id = await guestMeeting('HOST');
    const page = await meetingService.table({ page: 1, page_size: 10 });
    expect(page.rows.find((r) => r.id === id)).toMatchObject({ user_name: 'Asha Rao', is_guest: true });
    expect(meetingResolvers.OnboardingMeeting.onboarded_status({ user_id: null, kind: 'HOST' })).toBeNull();
    // The guest's slot is held for everybody, the signed-out visitor included.
    const held = present((await MeetingModel.findById(id).lean())?.requested_at, 'the held slot').toISOString();
    expect(await freeSlots()).not.toContain(held);
    // A signed-in member reads the same grid, with or without a kind.
    const member = { user: { id: new Types.ObjectId().toString() } } as unknown as GraphQLContext;
    const theirs = await meetingResolvers.Query.meetingSlots(null, {}, member);
    expect(theirs.find((slot) => slot.start_at === held)).toMatchObject({ available: false });
  });

  it('refuses to approve a row with neither an account nor a guest behind it', async () => {
    // Broken data no writer produces; written raw because the schema would never hold it.
    const { insertedId } = await MeetingModel.collection.insertOne({
      kind: 'HOST',
      user_id: null,
      requested_at: new Date(),
      status: 'DONE',
      approval_status: 'NONE',
      created_at: new Date(),
    } as never);
    await expect(meetingService.decide(String(insertedId), 'APPROVED', 'Great call')).rejects.toThrow(
      'This meeting has neither an account nor a website guest behind it'
    );
    expect((await MeetingModel.findById(insertedId).lean())?.approval_status).toBe('NONE');
  });

  it('reads a legacy row (no source, no guest answers) as an app booking', async () => {
    const user = await UserModel.create({ auth: { email: 'old@example.com' }, profile: { first_name: 'Old' } });
    await MeetingModel.collection.insertOne({ kind: 'HOST', user_id: user._id, requested_at: new Date(), status: 'REQUESTED', created_at: new Date() } as never);
    const [row] = await meetingService.list({ kind: 'HOST' });
    expect(row).toMatchObject({ source: 'APP', is_guest: false, guest_survey_answers: [], user_email: 'old@example.com' });
  });
});

describe('the public reads the website needs', () => {
  it('serves the survey to a signed-out visitor', async () => {
    const q = await hostSurvey();
    const survey = await surveyResolvers.Query.activeSurveyFor(null, { kind: 'HOST', super_category_id: SUPER });
    expect(survey?.id).toBe(q.id);
  });
});
