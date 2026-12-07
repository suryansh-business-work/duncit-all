/**
 * External surveys against a real database: the Onboarding portal's builder
 * (create, edit, publish, copy, delete), a duncit.com visitor's whole journey
 * in both modes (start, autosave, submit, the email code, verification), the
 * CRM and user matching a verified email earns, the emails and Slack posts,
 * the logs, insights and the dashboard, and who may call what.
 * Only the transports (mail, Slack, OTP delivery), the captcha and the site
 * address are faked.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('@modules/platform/otp/otp.delivery', () => ({ deliverOtp: jest.fn() }));
jest.mock('@modules/platform/captcha/captcha.service', () => ({ assertCaptcha: jest.fn() }));
jest.mock('@modules/platform/slack/alerts/slackAlert.notify', () => ({ queueSlackAlert: jest.fn() }));
jest.mock('@services/email/email.service', () => ({ sendEmail: jest.fn().mockResolvedValue({}) }));
jest.mock('@config/url-configs', () => ({ getUrlConfigs: jest.fn().mockResolvedValue({ websiteUrl: 'https://duncit.test' }) }));

import { Types } from 'mongoose';
import type { GraphQLContext } from '@context';
import { UserModel } from '@modules/access/user/user.model';
import { HostLeadModel, VenueLeadModel } from '@modules/crm/crm/crm.model';
import { assertCaptcha } from '@modules/platform/captcha/captcha.service';
import { deliverOtp } from '@modules/platform/otp/otp.delivery';
import { queueSlackAlert } from '@modules/platform/slack/alerts/slackAlert.notify';
import { sendEmail } from '@services/email/email.service';
import { logs } from '@observability/log';
import { ExternalSurveyModel, ExternalSurveyResponseModel } from '../../external/externalSurvey.model';
import { externalSurveyResolvers } from '../../external/externalSurvey.resolver';
import { sendRespondentEmails } from '../../external/externalSurvey.notify';
import { SurveyLogModel } from '../../external/surveyLog.model';
import { surveyLogService } from '../../external/surveyLog.service';

const { Query, Mutation } = externalSurveyResolvers;

const as = (roles: string[]) => ({ user: { id: new Types.ObjectId().toString(), roles } }) as unknown as GraphQLContext;
const manager = as(['ONBOARDING_MANAGER']);
const crm = as(['CRM_MANAGER']);
const support = as(['SUPPORT_USER']);
const outsider = as(['FINANCE_MANAGER']);
const anon = { user: null } as unknown as GraphQLContext;

const deliver = deliverOtp as jest.Mock;
const slack = queueSlackAlert as jest.Mock;
const mail = sendEmail as jest.Mock;

const refusal = async (promise: unknown) => {
  try {
    await promise;
  } catch (err) {
    const e = err as { message: string; extensions?: { code?: string; fields?: Record<string, string>; errors?: string[] } };
    return { message: e.message, ...e.extensions };
  }
  throw new Error('expected the call to be refused');
};

const QUESTIONS = [
  { type: 'SECTION', title: 'About your venue' },
  { qid: 'name', type: 'SHORT_TEXT', title: 'Venue name', required: true },
  { qid: 'vibe', type: 'SINGLE_CHOICE', title: 'Vibe', options: [{ oid: 'calm', label: 'Calm' }, { oid: 'loud', label: 'Loud' }] },
  { qid: 'nps', type: 'NPS', title: 'Would you recommend Duncit?' },
  { qid: 'again', type: 'YES_NO', title: 'Would you host again?' },
  { qid: 'stars', type: 'RATING', title: 'Rate onboarding', scale_max: 5 },
  { qid: 'story', type: 'LONG_TEXT', title: 'Anything else?' },
  { qid: 'perks', type: 'MULTI_CHOICE', title: 'Perks', options: [{ oid: 'wifi', label: 'Wi-Fi' }, { oid: 'parking', label: 'Parking' }, { oid: 'pets', label: 'Pets' }] },
];

const draft = (over: Record<string, unknown> = {}) => ({
  title: 'Venue feedback',
  description: 'Two minutes, promise.',
  audience: 'VENUE',
  mode: 'UNAUTH',
  questions: QUESTIONS,
  thank_you_title: 'Thanks!',
  thank_you_message: 'We read every answer.',
  ...over,
});

async function published(over: Record<string, unknown> = {}) {
  const created = await Mutation.createExternalSurvey({}, { input: draft(over) }, manager);
  return Mutation.setExternalSurveyStatus({}, { id: created.id, status: 'PUBLISHED' }, manager);
}

const ANSWERS = [
  { qid: 'name', value: 'Blue Door Cafe' },
  { qid: 'vibe', value: 'calm' },
  { qid: 'nps', value: '9' },
  { qid: 'again', value: 'YES' },
  { qid: 'stars', value: '4' },
  { qid: 'story', value: 'Loved the <b>team</b>' },
  { qid: 'perks', values: ['wifi', 'parking'] },
];

const sent = (medium: string) => ({ medium, status: 'SENT' });

beforeEach(() => {
  deliver.mockImplementation(({ medium }: { medium: string }) => Promise.resolve(sent(medium)));
  mail.mockResolvedValue({});
});

describe('building a survey', () => {
  it('creates a draft with a 10-character public code, its link and a log row', async () => {
    const created = await Mutation.createExternalSurvey({}, { input: draft() }, manager);

    expect(created).toMatchObject({ status: 'DRAFT', audience: 'VENUE', question_count: 7, views: 0 });
    expect(created.code).toMatch(/^[A-Za-z0-9]{10}$/);
    expect(created.url).toBe(`https://duncit.test/survey/for-venue/${created.code}`);
    expect(await Query.externalSurvey({}, { id: created.id }, manager)).toMatchObject({ id: created.id, title: 'Venue feedback' });
    expect(await SurveyLogModel.findOne({ event: 'SURVEY_CREATED' }).lean()).toMatchObject({ channel: 'EXTERNAL', source: 'PORTAL', survey_title: 'Venue feedback' });
  });

  it('refuses bad input field by field and saves nothing', async () => {
    const ext = await refusal(Mutation.createExternalSurvey({}, { input: draft({ title: '', questions: [{ type: 'DROPDOWN', title: 'One', options: [{ label: 'a' }] }] }) }, manager));

    expect(ext.code).toBe('BAD_USER_INPUT');
    expect(ext.errors?.join(' ')).toMatch(/Title is required/);
    expect(ext.errors?.join(' ')).toMatch(/needs at least two options/);
    expect(await ExternalSurveyModel.countDocuments()).toBe(0);
  });

  it('publishes only with something to answer, stamps the first publish and keeps it', async () => {
    const empty = await Mutation.createExternalSurvey({}, { input: draft({ questions: [{ type: 'SECTION', title: 'Just a heading' }] }) }, manager);
    expect(await refusal(Mutation.setExternalSurveyStatus({}, { id: empty.id, status: 'PUBLISHED' }, manager))).toMatchObject({
      message: 'Add at least one question before publishing',
    });

    const live = await published();
    expect(live.status).toBe('PUBLISHED');
    expect(live.published_at).not.toBeNull();
    const closed = await Mutation.setExternalSurveyStatus({}, { id: live.id, status: 'CLOSED' }, manager);
    const again = await Mutation.setExternalSurveyStatus({}, { id: live.id, status: 'PUBLISHED' }, manager);
    expect(again.published_at).toBe(live.published_at);
    expect(closed.status).toBe('CLOSED');
    const events = (await SurveyLogModel.find({ survey_id: live.id }).sort({ created_at: 1 }).lean()).map((l) => l.event);
    expect(events).toEqual(['SURVEY_CREATED', 'SURVEY_PUBLISHED', 'SURVEY_CLOSED', 'SURVEY_PUBLISHED']);
    const back = await Mutation.setExternalSurveyStatus({}, { id: live.id, status: 'DRAFT' }, manager);
    expect(back.status).toBe('DRAFT');
    expect(await SurveyLogModel.findOne({ survey_id: live.id, event: 'SURVEY_UPDATED' }).lean()).toMatchObject({ detail: 'Status PUBLISHED → DRAFT' });
  });

  it('edits a survey, but never empties a live one', async () => {
    const live = await published();
    const edited = await Mutation.updateExternalSurvey({}, { id: live.id, input: draft({ title: 'Venue feedback v2', mode: 'AUTH' }) }, manager);
    expect(edited).toMatchObject({ title: 'Venue feedback v2', mode: 'AUTH', code: live.code });

    expect(await refusal(Mutation.updateExternalSurvey({}, { id: live.id, input: draft({ questions: [] }) }, manager))).toMatchObject({
      code: 'BAD_USER_INPUT',
      message: 'A published survey needs at least one question. Close it first to empty it.',
    });
    expect(await refusal(Mutation.updateExternalSurvey({}, { id: 'nope', input: draft() }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('copies a survey into a fresh draft with its own link and an optional new title', async () => {
    const live = await published({ cta_label: 'Book a call', cta_url: 'https://duncit.com/book', response_limit: 50 });
    const copy = await Mutation.duplicateExternalSurvey({}, { id: live.id, title: '  Venue feedback (copy) ' }, manager);
    const sameTitle = await Mutation.duplicateExternalSurvey({}, { id: live.id }, manager);

    expect(copy).toMatchObject({ status: 'DRAFT', title: 'Venue feedback (copy)', cta_label: 'Book a call', response_limit: 50, question_count: 7, published_at: null });
    expect(copy.code).not.toBe(live.code);
    expect(sameTitle.title).toBe('Venue feedback');
    expect(await SurveyLogModel.findOne({ survey_id: copy.id }).lean()).toMatchObject({ detail: `Copied from ${live.id}` });
  });

  it('lists surveys through the shared table engine with search and filters', async () => {
    await published();
    await Mutation.createExternalSurvey({}, { input: draft({ title: 'Host check-in', audience: 'HOST' }) }, manager);

    const all = await Query.externalSurveysTable({}, {}, manager);
    expect(all.total).toBe(2);
    const hosts = await Query.externalSurveysTable({}, { query: { search: 'check-in' } }, manager);
    expect(hosts.rows.map((r) => r.title)).toEqual(['Host check-in']);
  });

  it('deletes a survey nobody finished (with its half-done answers) and refuses one with completed answers', async () => {
    const live = await published();
    await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    expect(await Mutation.deleteExternalSurvey({}, { id: live.id }, manager)).toBe(true);
    expect(await ExternalSurveyResponseModel.countDocuments()).toBe(0);
    expect(await Query.externalSurvey({}, { id: live.id }, manager)).toBeNull();

    const kept = await published();
    const session = await Mutation.startExternalSurvey({}, { input: { code: kept.code } });
    await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, captcha_token: 't', captcha_answer: 'a' } }, anon);
    expect(await refusal(Mutation.deleteExternalSurvey({}, { id: kept.id }, manager))).toMatchObject({
      message: 'This survey has completed responses. Close it instead of deleting it.',
    });
    expect(await refusal(Mutation.deleteExternalSurvey({}, { id: new Types.ObjectId().toString() }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('a visitor taking an UNAUTH survey', () => {
  it('shows the survey, counts the view, autosaves, then submits once', async () => {
    const live = await published();
    const page = await Query.publicExternalSurvey({}, { code: live.code });
    expect(page).toMatchObject({ title: 'Venue feedback', accepting: true, closed_reason: null, path: `/survey/for-venue/${live.code}` });
    expect(page.questions).toHaveLength(8);

    expect(await Mutation.recordExternalSurveyView({}, { code: live.code })).toBe(true);
    expect(await Mutation.recordExternalSurveyView({}, { code: 'bad' })).toBe(false);

    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code, tracking: { utm_source: 'instagram', device: 'MOBILE' } } });
    expect(session.token).toEqual(expect.any(String));
    const saved = await Mutation.saveExternalSurveyProgress({}, { input: { ...session, answers: [{ qid: 'name', value: 'Blue Door' }, { qid: 'nps', value: '42' }] } });
    expect(saved).toEqual({ progress: 14, answered_count: 1 });

    const result = await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, name: 'Asha', email: 'ignored@example.com', captcha_token: 't', captcha_answer: 'a' } }, anon);
    expect(result).toEqual({ status: 'COMPLETED', needs_verification: false, email: null, otp: null });

    const stored = await ExternalSurveyResponseModel.findById(session.response_id).lean();
    expect(stored).toMatchObject({ status: 'COMPLETED', progress: 100, answered_count: 7, name: 'Asha', email: null, tracking: { utm_source: 'instagram', device: 'MOBILE' } });
    expect(stored?.duration_seconds).toBeGreaterThanOrEqual(0);
    expect(slack).toHaveBeenCalledWith(
      expect.objectContaining({
        event: 'ONBOARDING_EXTERNAL_SURVEY_RESPONSE',
        reference: 'Venue feedback',
        path: `/surveys/external/${live.id}/responses`,
        query: { response: session.response_id },
        summary: expect.stringContaining('Vibe: Calm'),
        once: true,
      })
    );
    expect(deliver).not.toHaveBeenCalled();
    expect((await Query.externalSurvey({}, { id: live.id }, manager))?.views).toBe(1);

    // A double tap answers the same without doing anything twice.
    slack.mockClear();
    expect(await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS } }, anon)).toMatchObject({ status: 'COMPLETED', otp: null });
    expect(slack).not.toHaveBeenCalled();
    expect(await refusal(Mutation.saveExternalSurveyProgress({}, { input: { ...session, answers: [] } }))).toMatchObject({ code: 'CONFLICT' });
  });

  it('checks the answers before the captcha, so a typo never spends it', async () => {
    const live = await published();
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });

    const bad = await refusal(Mutation.submitExternalSurvey({}, { input: { ...session, answers: [{ qid: 'vibe', value: 'nope' }], captcha_token: 't' } }, anon));
    expect(bad).toMatchObject({ code: 'BAD_USER_INPUT', fields: { name: 'This question is required', vibe: 'Pick from the options shown' } });
    expect(assertCaptcha).not.toHaveBeenCalled();

    expect(await refusal(Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS } }, anon))).toMatchObject({ code: 'CAPTCHA_REQUIRED' });
    (assertCaptcha as jest.Mock).mockImplementationOnce(() => {
      throw new Error('Wrong letters');
    });
    expect(await refusal(Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, captcha_token: 't', captcha_answer: 'x' } }, anon))).toMatchObject({
      message: 'Wrong letters',
    });
    expect(await ExternalSurveyResponseModel.findById(session.response_id).lean()).toMatchObject({ status: 'IN_PROGRESS' });
  });

  it('treats a wrong token or a malformed id exactly like a missing response', async () => {
    const live = await published();
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    const ended = 'This survey session has ended. Please open the link again.';

    expect(await refusal(Mutation.saveExternalSurveyProgress({}, { input: { ...session, token: 'stolen', answers: [] } }))).toMatchObject({ code: 'NOT_FOUND', message: ended });
    expect(await refusal(Mutation.saveExternalSurveyProgress({}, { input: { response_id: 'x', token: 't', answers: [] } }))).toMatchObject({ code: 'NOT_FOUND', message: ended });
    expect(await refusal(Mutation.saveExternalSurveyProgress({}, { input: { response_id: new Types.ObjectId().toString(), token: 't', answers: [] } }))).toMatchObject({
      message: ended,
    });
  });

  it('never shows a draft, and says why a published one stopped taking answers', async () => {
    const created = await Mutation.createExternalSurvey({}, { input: draft() }, manager);
    expect(await refusal(Query.publicExternalSurvey({}, { code: created.code }))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(Query.publicExternalSurvey({}, { code: '../etc' }))).toMatchObject({ code: 'NOT_FOUND' });

    const full = await published({ response_limit: 1 });
    const first = await Mutation.startExternalSurvey({}, { input: { code: full.code } });
    await Mutation.submitExternalSurvey({}, { input: { ...first, answers: ANSWERS, captcha_token: 't' } }, anon);
    expect(await Query.publicExternalSurvey({}, { code: full.code })).toMatchObject({ accepting: false, closed_reason: 'FULL' });
    expect(await refusal(Mutation.startExternalSurvey({}, { input: { code: full.code } }))).toMatchObject({ code: 'FORBIDDEN' });

    const expired = await published({ close_at: '2020-01-01T00:00:00.000Z' });
    expect(await Query.publicExternalSurvey({}, { code: expired.code })).toMatchObject({ closed_reason: 'EXPIRED' });

    const open = await published();
    const late = await Mutation.startExternalSurvey({}, { input: { code: open.code } });
    await Mutation.setExternalSurveyStatus({}, { id: open.id, status: 'CLOSED' }, manager);
    expect(await Query.publicExternalSurvey({}, { code: open.code })).toMatchObject({ closed_reason: 'CLOSED' });
    expect(await Mutation.recordExternalSurveyView({}, { code: open.code })).toBe(false);
    expect(await refusal(Mutation.submitExternalSurvey({}, { input: { ...late, answers: ANSWERS, captcha_token: 't' } }, anon))).toMatchObject({ code: 'FORBIDDEN' });
  });
});

async function seedPeople(email: string) {
  const user = await UserModel.collection.insertOne({ auth: { email }, profile: { first_name: 'Asha', last_name: 'Rao' } });
  const venue = await VenueLeadModel.collection.insertOne({ venue_name: 'Blue Door Cafe', contacts: [{ email: email.toUpperCase() }] });
  const host = await HostLeadModel.collection.insertOne({ host_name: 'Asha Hosts', contacts: [{ email }] });
  await VenueLeadModel.collection.insertOne({ venue_name: 'Someone else', contacts: [{ email: 'other@example.com' }] });
  return { userId: String(user.insertedId), venueId: String(venue.insertedId), hostId: String(host.insertedId) };
}

describe('a visitor taking an AUTH survey', () => {
  it('saves the answers before the email is proved, then links the person and mails them on verification', async () => {
    const email = 'asha@example.com';
    const people = await seedPeople(email);
    const live = await published({ mode: 'AUTH' });
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });

    expect(await refusal(Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, email: 'nope', captcha_token: 't' } }, anon))).toMatchObject({
      code: 'BAD_USER_INPUT',
      fields: { email: 'Enter a valid email address' },
    });

    const submitted = await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, name: '  ', email: ' Asha@Example.com ', captcha_token: 't' } }, anon);
    expect(submitted).toMatchObject({ status: 'COMPLETED', needs_verification: true, email, otp: { sent: true, test_code: null, error: null } });
    expect(deliver).toHaveBeenCalledWith(expect.objectContaining({ medium: 'EMAIL', email, purpose: 'EXTERNAL_SURVEY_EMAIL', recipient_name: 'asha' }));
    expect(await ExternalSurveyResponseModel.findById(session.response_id).lean()).toMatchObject({ status: 'COMPLETED', email, email_verified: false });
    // Unverified answers are on no one's record yet.
    expect(await Query.crmLeadExternalSurveys({}, { entity_type: 'VENUE_LEAD', lead_id: people.venueId }, crm)).toEqual([]);

    expect(await refusal(Mutation.resendExternalSurveyCode({}, { input: session }))).toMatchObject({ message: expect.stringMatching(/wait|seconds/i) });
    expect(await refusal(Mutation.verifyExternalSurveyEmail({}, { input: { ...session, code: '000000' } }))).toMatchObject({ code: expect.any(String) });

    const code = deliver.mock.calls.at(-1)?.[0].code as string;
    expect(await Mutation.verifyExternalSurveyEmail({}, { input: { ...session, code } })).toEqual({ verified: true, email });
    expect(await Mutation.verifyExternalSurveyEmail({}, { input: { ...session, code } })).toEqual({ verified: true, email });

    const stored = await ExternalSurveyResponseModel.findById(session.response_id).lean();
    expect(stored).toMatchObject({ email_verified: true, matched_user_id: people.userId });
    expect(stored?.matched_leads.map((l) => l.lead_id).sort()).toEqual([people.venueId, people.hostId].sort());

    const onLead = await Query.crmLeadExternalSurveys({}, { entity_type: 'VENUE_LEAD', lead_id: people.venueId }, crm);
    expect(onLead).toHaveLength(1);
    expect(onLead[0].items.find((i) => i.qid === 'vibe')?.answer).toBe('Calm');
    expect(await Query.userExternalSurveyResponses({}, { user_id: people.userId }, support)).toHaveLength(1);

    await waitFor(() => mail.mock.calls.length === 2);
    const templates = mail.mock.calls.map((c) => c[0].template).sort();
    expect(templates).toEqual(['survey-results', 'survey-thank-you']);
    const results = mail.mock.calls.find((c) => c[0].template === 'survey-results')?.[0];
    expect(results.vars.answers_html).toContain('Loved the &lt;b&gt;team&lt;/b&gt;');
    expect(results.vars.survey_url).toBe(`https://duncit.test/survey/for-venue/${live.code}`);
    expect(results.vars.name).toBe('asha');
    const events = (await SurveyLogModel.find({ response_id: session.response_id }).lean()).map((l) => l.event).sort();
    expect(events).toEqual(['EMAIL_VERIFIED', 'RESPONSE_SUBMITTED', 'RESULTS_EMAILED']);

    expect(await refusal(Mutation.resendExternalSurveyCode({}, { input: session }))).toMatchObject({ code: 'CONFLICT' });
  });

  it('reports a mailer that cannot send without losing the answers, and echoes the code only when stubbed', async () => {
    const live = await published({ mode: 'AUTH' });
    const one = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    deliver.mockResolvedValueOnce({ medium: 'EMAIL', status: 'STUBBED', reason: 'no mailer' });
    const stubbed = await Mutation.submitExternalSurvey({}, { input: { ...one, answers: ANSWERS, email: 'stub@example.com', captcha_token: 't' } }, anon);
    expect(stubbed.otp).toMatchObject({ sent: false, test_code: expect.stringMatching(/^\d{6}$/), error: null });

    const two = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    deliver.mockResolvedValueOnce({ medium: 'EMAIL', status: 'FAILED', reason: 'Mailbox full' });
    const failed = await Mutation.submitExternalSurvey({}, { input: { ...two, answers: ANSWERS, email: 'full@example.com', captcha_token: 't' } }, anon);
    expect(failed.status).toBe('COMPLETED');
    expect(failed.otp).toMatchObject({ sent: false, test_code: null });
    expect(failed.otp?.error).toEqual(expect.any(String));
    expect(await ExternalSurveyResponseModel.findById(two.response_id).lean()).toMatchObject({ status: 'COMPLETED', email: 'full@example.com' });
  });

  it('has no code to send or check for an UNAUTH response or an unfinished one', async () => {
    const unauth = await published();
    const a = await Mutation.startExternalSurvey({}, { input: { code: unauth.code } });
    expect(await refusal(Mutation.resendExternalSurveyCode({}, { input: a }))).toMatchObject({ message: 'There is no email to send a code to.' });
    expect(await refusal(Mutation.verifyExternalSurveyEmail({}, { input: { ...a, code: '123456' } }))).toMatchObject({ message: 'There is no email to verify.' });
    expect(await refusal(Mutation.verifyExternalSurveyEmail({}, { input: { ...a, code: ' ' } }))).toMatchObject({ code: 'BAD_USER_INPUT' });
  });
});

async function waitFor(check: () => boolean, tries = 50) {
  for (let i = 0; i < tries && !check(); i += 1) {
    // eslint-disable-next-line no-await-in-loop -- polling a fire-and-forget send
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  expect(check()).toBe(true);
}

describe('the respondent emails', () => {
  it('sends each email once, skips an unverified or emailless response and survives a refusing mailer', async () => {
    const live = await published({ mode: 'AUTH' });
    const survey = await ExternalSurveyModel.findById(live.id).lean();
    const make = (over: Record<string, unknown>) =>
      ExternalSurveyResponseModel.create({ survey_id: live.id, audience: 'VENUE', mode: 'AUTH', status: 'COMPLETED', token_hash: 'x', ...over });

    const verified = await make({ email: 'v@example.com', email_verified: true, answers: [] });
    expect(await sendRespondentEmails(survey!, verified.toObject())).toBe(true);
    expect(await sendRespondentEmails(survey!, verified.toObject())).toBe(false);
    expect(mail).toHaveBeenCalledTimes(2);
    expect(mail.mock.calls.find((c) => c[0].template === 'survey-results')?.[0].vars.answers_html).toContain('{{t:email.surveyResults.noAnswer}}');

    const unverified = await make({ email: 'u@example.com' });
    expect(await sendRespondentEmails(survey!, unverified.toObject())).toBe(false);
    expect(await sendRespondentEmails(survey!, (await make({})).toObject())).toBe(false);

    mail.mockRejectedValueOnce(new Error('SMTP down'));
    const refused = await make({ email: 'r@example.com', email_verified: true });
    expect(await sendRespondentEmails({ ...survey!, thank_you_message: '' }, refused.toObject())).toBe(false);
    expect(logs.server.warn).toHaveBeenCalledWith('external-survey', 'respondent-emails', expect.objectContaining({ response_id: String(refused._id) }));
  });
});

describe('responses, insights and the dashboard', () => {
  async function seedResponses() {
    const live = await published({ mode: 'AUTH' });
    for (const [i, answers] of [ANSWERS, [{ qid: 'name', value: 'Two' }, { qid: 'vibe', value: 'loud' }, { qid: 'nps', value: '3' }, { qid: 'stars', value: '2' }]].entries()) {
      // eslint-disable-next-line no-await-in-loop -- sequential visitors
      const s = await Mutation.startExternalSurvey({}, { input: { code: live.code, tracking: { utm_source: 'mail', device: i ? 'DESKTOP' : 'MOBILE' } } });
      // eslint-disable-next-line no-await-in-loop
      await Mutation.submitExternalSurvey({}, { input: { ...s, answers, email: `p${i}@example.com`, captcha_token: 't' } }, anon);
    }
    const stuck = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    await Mutation.saveExternalSurveyProgress({}, { input: { ...stuck, answers: [{ qid: 'name', value: 'Stuck' }] } });
    await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    await Mutation.recordExternalSurveyView({}, { code: live.code });
    return live;
  }

  it('lists a survey’s responses, opens one and deletes one with a log row', async () => {
    const live = await seedResponses();
    const table = await Query.externalSurveyResponsesTable({}, { survey_id: live.id }, manager);
    expect(table.total).toBe(4);
    const done = await Query.externalSurveyResponsesTable({}, { survey_id: live.id, query: { search: 'p0@example.com' } }, manager);
    expect(done.rows).toHaveLength(1);

    const one = await Query.externalSurveyResponse({}, { id: done.rows[0].id }, manager);
    expect(one).toMatchObject({ survey_title: 'Venue feedback', email: 'p0@example.com', status: 'COMPLETED' });
    expect(await Query.externalSurveyResponse({}, { id: 'bad' }, manager)).toBeNull();

    expect(await Mutation.deleteExternalSurveyResponse({}, { id: done.rows[0].id }, manager)).toBe(true);
    expect(await refusal(Mutation.deleteExternalSurveyResponse({}, { id: done.rows[0].id }, manager))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await SurveyLogModel.findOne({ event: 'RESPONSE_DELETED' }).lean()).toMatchObject({ respondent_email: 'p0@example.com', actor_id: (manager.user as { id: string }).id });
  });

  it('charts the funnel, drop-off and every question type', async () => {
    const live = await seedResponses();
    const ins = await Query.externalSurveyInsights({}, { id: live.id }, manager);

    expect(ins).toMatchObject({ views: 1, starts: 4, completions: 2, verified: 0, in_progress: 2, start_rate: 4, completion_rate: 0.5, verify_rate: 0, stopped_before_first: 1 });
    expect(ins.daily.reduce((s, d) => s + d.count, 0)).toBe(2);
    const byQid = Object.fromEntries(ins.questions.map((q) => [q.qid, q]));
    expect(byQid.name).toMatchObject({ answered: 3, stopped_after: 1, samples: ['Two', 'Blue Door Cafe'] });
    expect(byQid.vibe.options).toEqual([
      { id: 'calm', label: 'Calm', count: 1 },
      { id: 'loud', label: 'Loud', count: 1 },
    ]);
    expect(byQid.nps.nps).toEqual({ score: 0, promoters: 1, passives: 0, detractors: 1 });
    expect(byQid.stars.average).toBe(3);
    expect(byQid.again.options).toEqual([{ id: 'YES', label: 'YES', count: 1 }, { id: 'NO', label: 'NO', count: 0 }]);
    expect(byQid.story.samples).toEqual(['Loved the <b>team</b>']);
    // A multi-choice row counts the most-picked option as its people; nobody picked pets.
    expect(byQid.perks).toMatchObject({ answered: 1, options: [{ id: 'wifi', count: 1 }, { id: 'parking', count: 1 }, { id: 'pets', count: 0 }] });
    expect(await refusal(Query.externalSurveyInsights({}, { id: new Types.ObjectId().toString() }, manager))).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('adds up external and internal activity on the dashboard', async () => {
    const live = await seedResponses();
    await Mutation.createExternalSurvey({}, { input: draft({ title: 'Draft one' }) }, manager);
    const { SurveyResponseModel } = await import('../../survey.model');
    const { LeadSurveyEntryModel } = await import('../../leadSurveyEntry.model');
    await SurveyResponseModel.collection.insertOne({ kind: 'HOST', submitted_at: new Date() });
    await LeadSurveyEntryModel.collection.insertMany([
      { filled: true, source: 'MANUAL', submitted_at: new Date() },
      { filled: false, source: 'LINK', submitted_at: new Date() },
    ]);

    const dash = await Query.surveyDashboard({}, {}, manager);
    expect(dash.days).toBe(30);
    expect(dash.external).toMatchObject({ surveys: 2, published: 1, drafts: 1, closed: 0, views: 1, starts: 4, completions: 2, completion_rate: 0.5 });
    expect(dash.internal).toMatchObject({ responses: 2, app_responses: 1, lead_responses: 1, by_kind: [{ key: 'HOST', count: 1 }], lead_by_source: [{ key: 'MANUAL', count: 1 }] });
    expect(dash.daily.reduce((s, d) => s + d.external, 0)).toBe(2);
    expect(dash.daily.reduce((s, d) => s + d.internal, 0)).toBe(2);
    expect(dash.by_audience).toEqual([{ key: 'VENUE', count: 2 }]);
    expect(dash.by_device).toEqual(expect.arrayContaining([{ key: 'MOBILE', count: 1 }, { key: 'DESKTOP', count: 1 }, { key: '', count: 2 }]));
    expect(dash.top_surveys).toEqual([expect.objectContaining({ id: live.id, title: 'Venue feedback', completions: 2, views: 1 })]);
  });

  it('keeps the two log channels apart and never lets a failed log fail the caller', async () => {
    await surveyLogService.record({ channel: 'INTERNAL', event: 'RESPONSE_SUBMITTED', source: 'APP', survey_title: 'Host onboarding' });
    await published();
    expect((await Query.surveyLogsTable({}, { channel: 'INTERNAL' }, manager)).rows.map((r) => r.survey_title)).toEqual(['Host onboarding']);
    expect((await Query.surveyLogsTable({}, { channel: 'EXTERNAL' }, manager)).total).toBe(2);

    await expect(surveyLogService.record({ channel: 'NOPE' as never, event: 'RESPONSE_SUBMITTED', source: 'APP' })).resolves.toBeUndefined();
    expect(logs.server.warn).toHaveBeenCalledWith('survey-log', 'record', expect.objectContaining({ channel: 'NOPE' }));
  });
});

describe('who may call what', () => {
  it('admits only onboarding staff to the builder, logs and insights', async () => {
    for (const ctx of [outsider, crm, anon]) {
      // eslint-disable-next-line no-await-in-loop -- one role at a time
      expect(await refusal(Promise.resolve().then(() => Query.externalSurveysTable({}, {}, ctx)))).toMatchObject({ code: expect.stringMatching(/FORBIDDEN|UNAUTHENTICATED/) });
    }
    await expect(Promise.resolve().then(() => Mutation.createExternalSurvey({}, { input: draft() }, outsider))).rejects.toBeDefined();
    await expect(Promise.resolve().then(() => Query.surveyDashboard({}, {}, support))).rejects.toBeDefined();
    expect(await Query.externalSurveysTable({}, {}, as(['SUPER_ADMIN']))).toMatchObject({ total: 0 });
  });

  it('admits CRM staff to the lead tab and user readers to the user page, and checks the lead', async () => {
    await expect(Promise.resolve().then(() => Query.crmLeadExternalSurveys({}, { entity_type: 'VENUE_LEAD', lead_id: new Types.ObjectId().toString() }, outsider))).rejects.toBeDefined();
    await expect(Promise.resolve().then(() => Query.userExternalSurveyResponses({}, { user_id: new Types.ObjectId().toString() }, crm))).rejects.toBeDefined();

    expect(await refusal(Query.crmLeadExternalSurveys({}, { entity_type: 'PET_LEAD', lead_id: 'x' }, crm))).toMatchObject({ code: 'BAD_USER_INPUT' });
    expect(await refusal(Query.crmLeadExternalSurveys({}, { entity_type: 'HOST_LEAD', lead_id: 'x' }, crm))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await refusal(Query.crmLeadExternalSurveys({}, { entity_type: 'HOST_LEAD', lead_id: new Types.ObjectId().toString() }, crm))).toMatchObject({ code: 'NOT_FOUND' });
    const bare = await VenueLeadModel.collection.insertOne({ venue_name: 'No contacts' });
    expect(await Query.crmLeadExternalSurveys({}, { entity_type: 'VENUE_LEAD', lead_id: String(bare.insertedId) }, crm)).toEqual([]);

    expect(await Query.userExternalSurveyResponses({}, { user_id: 'bad' }, support)).toEqual([]);
    const noEmail = await UserModel.collection.insertOne({ profile: { first_name: 'No' } });
    expect(await Query.userExternalSurveyResponses({}, { user_id: String(noEmail.insertedId) }, support)).toEqual([]);
  });
});

describe('the rarer paths', () => {
  it('draws a new public code when one collides, and gives up on other errors or after five tries', async () => {
    const dup = Object.assign(new Error('E11000 duplicate key error index: code_1'), { code: 11000 });
    const create = jest.spyOn(ExternalSurveyModel, 'create');
    create.mockRejectedValueOnce(dup);
    expect((await Mutation.createExternalSurvey({}, { input: draft() }, manager)).code).toMatch(/^[A-Za-z0-9]{10}$/);
    expect(create).toHaveBeenCalledTimes(2);

    create.mockRejectedValueOnce(new Error('disk full'));
    expect(await refusal(Mutation.createExternalSurvey({}, { input: draft() }, manager))).toMatchObject({ message: 'disk full' });

    for (let i = 0; i < 5; i += 1) create.mockRejectedValueOnce(dup);
    expect(await refusal(Mutation.createExternalSurvey({}, { input: draft() }, manager))).toMatchObject({ message: dup.message });
    create.mockRejectedValueOnce(Object.assign(new Error('E11000 duplicate key error index: email_1'), { code: 11000 }));
    expect(await refusal(Mutation.createExternalSurvey({}, { input: draft() }, manager))).toMatchObject({ message: expect.stringContaining('email_1') });
    create.mockRestore();
  });

  it('reports an email code that could not even be requested, keeping the answers', async () => {
    const { otpService } = await import('@modules/platform/otp/otp.service');
    const live = await published({ mode: 'AUTH' });
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    const request = jest.spyOn(otpService, 'request').mockRejectedValueOnce('provider offline');
    const result = await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, email: 'x@example.com', captcha_token: 't' } }, anon);
    expect(result).toMatchObject({ status: 'COMPLETED', otp: { sent: false, error: 'provider offline', expires_at: null } });
    const again = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    request.mockRejectedValueOnce(new Error('Too many codes'));
    const second = await Mutation.submitExternalSurvey({}, { input: { ...again, answers: ANSWERS, email: 'y@example.com', captcha_token: 't' } }, anon);
    expect(second.otp).toMatchObject({ sent: false, error: 'Too many codes' });
    request.mockRestore();
  });

  it('links a person with no Duncit account and an unnamed lead, and still shows answers to a survey since removed', async () => {
    const lead = await VenueLeadModel.collection.insertOne({ contacts: [{ email: 'solo@example.com' }] });
    const live = await published({ mode: 'AUTH' });
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, name: 'Solo', email: 'solo@example.com', captcha_token: 't' } }, anon);
    const code = deliver.mock.calls.at(-1)?.[0].code as string;
    await Mutation.verifyExternalSurveyEmail({}, { input: { ...session, code } });

    const stored = await ExternalSurveyResponseModel.findById(session.response_id).lean();
    expect(stored).toMatchObject({ matched_user_id: null, matched_leads: [{ entity_type: 'VENUE_LEAD', lead_id: String(lead.insertedId), name: '' }] });

    await ExternalSurveyModel.deleteOne({ _id: live.id });
    const onLead = await Query.crmLeadExternalSurveys({}, { entity_type: 'VENUE_LEAD', lead_id: String(lead.insertedId) }, crm);
    expect(onLead).toEqual([expect.objectContaining({ survey_title: '', items: [], email: 'solo@example.com' })]);
  });

  it('reads an empty dashboard as zeros and "not enough data", and a removed top survey as blank', async () => {
    const empty = await Query.surveyDashboard({}, { days: 7 }, manager);
    expect(empty).toMatchObject({
      days: 7,
      external: { surveys: 0, views: 0, starts: 0, completions: 0, completion_rate: null, avg_duration_seconds: null },
      internal: { responses: 0 },
      daily: [],
      top_surveys: [],
    });

    const live = await published();
    const s = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    await Mutation.submitExternalSurvey({}, { input: { ...s, answers: ANSWERS, captcha_token: 't' } }, anon);
    await ExternalSurveyModel.deleteOne({ _id: live.id });
    const { SurveyResponseModel } = await import('../../survey.model');
    const twoDaysAgo = new Date(Date.now() - 2 * 86_400_000);
    await SurveyResponseModel.collection.insertOne({ kind: 'VENUE', submitted_at: twoDaysAgo });
    const after = await Query.surveyDashboard({}, {}, manager);
    expect(after.daily).toHaveLength(2);
    expect(after.daily[0]).toMatchObject({ external: 0, internal: 1 });
    expect(after.daily[0].date < after.daily[1].date).toBe(true);
    expect(after.top_surveys).toEqual([{ id: live.id, title: '', audience: '', mode: '', status: '', views: 0, completions: 1 }]);
  });

  it('charts a survey nobody has opened as "not enough data"', async () => {
    const created = await Mutation.createExternalSurvey({}, { input: draft({ questions: [QUESTIONS[2], QUESTIONS[5]] }) }, manager);
    expect(await refusal(Query.externalSurveyInsights({}, { id: 'bad' }, manager))).toMatchObject({ code: 'NOT_FOUND' });
    const ins = await Query.externalSurveyInsights({}, { id: created.id, days: 7 }, manager);
    expect(ins).toMatchObject({ views: 0, starts: 0, start_rate: null, completion_rate: null, verify_rate: null, avg_duration_seconds: null, daily: [] });
    expect(ins.questions.find((q) => q.qid === 'vibe')?.options.every((o) => o.count === 0)).toBe(true);
    expect(ins.questions.find((q) => q.qid === 'stars')).toMatchObject({ answered: 0, average: null, samples: [] });
  });
});

describe('races and removed records', () => {
  it('answers a submit that lost the race to another tab without doing anything twice', async () => {
    const live = await published({ mode: 'AUTH' });
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    const update = jest.spyOn(ExternalSurveyResponseModel, 'findOneAndUpdate').mockReturnValueOnce({ lean: () => Promise.resolve(null) } as never);
    const lost = await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, email: 'tab@example.com', captcha_token: 't' } }, anon);
    expect(lost).toEqual({ status: 'COMPLETED', needs_verification: true, email: 'tab@example.com', otp: null });
    expect(slack).not.toHaveBeenCalled();
    expect(deliver).not.toHaveBeenCalled();
    update.mockRestore();
  });

  it('tells a double-tapped AUTH submit the email still needs its code', async () => {
    const live = await published({ mode: 'AUTH' });
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, email: 'tap@example.com', captcha_token: 't' } }, anon);
    expect(await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS } }, anon)).toEqual({
      status: 'COMPLETED',
      needs_verification: true,
      email: 'tap@example.com',
      otp: null,
    });
  });

  it('verifies a person who matches nobody, and logs (not throws) a failing email claim', async () => {
    const live = await published({ mode: 'AUTH' });
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    await Mutation.submitExternalSurvey({}, { input: { ...session, answers: ANSWERS, email: 'nobody@example.com', captcha_token: 't' } }, anon);
    const code = deliver.mock.calls.at(-1)?.[0].code as string;
    const claim = jest.spyOn(ExternalSurveyResponseModel, 'updateOne').mockRejectedValueOnce(new Error('db blip'));
    expect(await Mutation.verifyExternalSurveyEmail({}, { input: { ...session, code } })).toEqual({ verified: true, email: 'nobody@example.com' });
    await waitFor(() => (logs.server.warn as jest.Mock).mock.calls.some((c) => c[1] === 'verify-emails'));
    claim.mockRestore();
    expect(await SurveyLogModel.findOne({ event: 'EMAIL_VERIFIED' }).lean()).toMatchObject({ lead_entity: null, lead_id: null, user_id: null, detail: null });
  });

  it('ends a session whose survey was removed, and deletes a response of a removed survey', async () => {
    const live = await published();
    const session = await Mutation.startExternalSurvey({}, { input: { code: live.code } });
    await ExternalSurveyModel.deleteOne({ _id: live.id });
    expect(await refusal(Mutation.saveExternalSurveyProgress({}, { input: { ...session, answers: [] } }))).toMatchObject({ code: 'NOT_FOUND' });

    expect(await Mutation.deleteExternalSurveyResponse({}, { id: session.response_id }, manager)).toBe(true);
    expect(await SurveyLogModel.findOne({ event: 'RESPONSE_DELETED' }).lean()).toMatchObject({ survey_title: '', audience: 'VENUE' });
    expect(await refusal(Mutation.deleteExternalSurveyResponse({}, { id: 'bad' }, manager))).toMatchObject({ code: 'NOT_FOUND' });
    expect(await Query.externalSurvey({}, { id: 'bad' }, manager)).toBeNull();
  });
});
