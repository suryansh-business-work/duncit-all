/**
 * What people can do with the Notetaker, through the GraphQL resolvers, against
 * a real database: who sees and changes which meeting (console role, owner,
 * Employee managers), scheduling with consent and a real linked record, the
 * bot's lifecycle actions, note edits and review, and saving reviewed notes to
 * a CRM lead exactly once. Only the AI and the CRM log writer are stubbed.
 */
import { Types } from 'mongoose';

jest.mock('@services/openai/openai.client', () => ({ ...jest.requireActual('@services/openai/openai.client'), openaiChat: jest.fn() }));
jest.mock('@modules/ai/prompt/prompt.service', () => ({ ...jest.requireActual('@modules/ai/prompt/prompt.service'), resolvePrompt: jest.fn() }));
jest.mock('@modules/crm/manualLog/manualLog.service', () => ({ manualLogService: { create: jest.fn() } }));
jest.mock('../../notetaker.worker.client', () => ({ ...jest.requireActual('../../notetaker.worker.client'), workerUnavailableReason: jest.fn() }));

import { openaiChat } from '@services/openai/openai.client';
import { resolvePrompt } from '@modules/ai/prompt/prompt.service';
import { manualLogService } from '@modules/crm/manualLog/manualLog.service';
import { UserModel } from '@modules/access/user/user.model';
import { logs } from '@observability/log';
import { HrEmployeeModel } from '@modules/hr/employee/employee.model';
import { VenueLeadModel } from '@modules/crm/crm/crm.model';
import { MeetingModel } from '@modules/survey/meeting.model';
import { TranscriptModel } from '@modules/ai/speech/transcript/transcript.model';
import type { AuthUser, GraphQLContext } from '@context';
import { notetakerResolvers } from '../../graphql/notetaker.resolver';
import { NotetakerMeetingModel } from '../../notetaker.model';
import { workerUnavailableReason } from '../../notetaker.worker.client';
import { NOTETAKER_DEFAULTS, NotetakerSettingsModel } from '../../notetakerSettings.model';
import { createMeeting, OWNER, piece, reloadMeeting } from '../notetaker.fixtures';

const { Query: Q, Mutation: M } = notetakerResolvers;
const createLog = manualLogService.create as jest.Mock;
const chat = openaiChat as jest.Mock;
const workerReason = workerUnavailableReason as jest.Mock;

const user = (roles: string[], id = new Types.ObjectId()): AuthUser => ({ id: String(id), roles, email: null });
const ctx = (who: AuthUser | null) => ({ user: who }) as unknown as GraphQLContext;

const OWNER_CRM = user(['CRM_MANAGER'], OWNER);
const OTHER_CRM = user(['CRM_MANAGER']);
const TECH = user(['TECH_MANAGER']);
const AI = user(['AI_MANAGER']);
const MEMBER = user(['MEMBER']);

const NOTES = {
  summary: 'They will pay ₹5,000 <monthly>.',
  decisions: ['Start in January'],
  action_items: [{ text: 'Send the contract', owner: 'Ravi', due: 'Friday', done: false }],
  blockers: [],
  requirements: [],
  objections: [],
  commitments: [],
  follow_ups: [],
  completed_work: [],
  outputs: [],
};
const NOTES_JSON = JSON.stringify({ ...NOTES, action_items: [{ text: 'Send the contract', owner: 'Ravi', due: 'Friday' }] });

const meetUrl = 'https://meet.google.com/abc-defg-hij';
const schedule = (who: AuthUser, input: Record<string, unknown>) =>
  M.scheduleNotetakerMeeting(null, { input: { source: 'CRM', title: 'Pitch call', meeting_url: meetUrl, consent_confirmed: true, ...input } }, ctx(who));

const settingsOn = (values: Record<string, unknown> = {}) => NotetakerSettingsModel.create({ key: 'default', values: { ...NOTETAKER_DEFAULTS, enabled: true, ...values } });
const errorOf = async (promise: Promise<unknown>) => promise.then(() => null, (e: { message: string; extensions?: { code?: string; errors?: string[] } }) => e);

beforeEach(async () => {
  await settingsOn();
  await UserModel.collection.insertOne({ _id: OWNER, email: 'ravi@duncit.com', profile: { first_name: 'Ravi', last_name: 'K' } });
  (resolvePrompt as jest.Mock).mockResolvedValue({ content: 'P', model: '' });
  chat.mockResolvedValue({ ok: true, content: NOTES_JSON, model: 'm', usage: {} });
  createLog.mockResolvedValue({ id: 'log-1' });
  workerReason.mockResolvedValue('');
});

describe('scheduling', () => {
  it('schedules a future meeting under the console bot, with the consent on record', async () => {
    const at = new Date(Date.now() + 3_600_000).toISOString();
    const view = await schedule(OWNER_CRM, { scheduled_at: at, auto_join: false, language: 'hi' });
    expect(view).toMatchObject({ status: 'SCHEDULED', bot_name: 'Duncit CRM Note Taker', scheduled_at: at, auto_join: false, language: 'hi', owner_name: 'Ravi K', consent_confirmed_by: 'Ravi K', link: null });
    expect(view.events.map((e) => e.action)).toEqual(['SCHEDULED', 'CONSENT']);
  });

  it('queues a meeting without a time (or a past one) to join now, in the default language', async () => {
    const now = await schedule(OTHER_CRM, {});
    expect(now).toMatchObject({ status: 'QUEUED', auto_join: true, language: 'mixed', owner_name: '', consent_confirmed_by: OTHER_CRM.id });
    const past = await schedule(OWNER_CRM, { scheduled_at: '2020-01-01T00:00:00.000Z' });
    expect(past.status).toBe('QUEUED');
  });

  it('speaks the console’s language when it has one, and an explicit choice wins', async () => {
    const { sources, ...rest } = NOTETAKER_DEFAULTS;
    await NotetakerSettingsModel.deleteMany({});
    await NotetakerSettingsModel.create({ key: 'default', values: { ...rest, enabled: true, sources: sources.map((s) => (s.source === 'CRM' ? { ...s, language: 'hi' } : s)) } });
    expect((await schedule(OWNER_CRM, {})).language).toBe('hi');
    expect((await schedule(OWNER_CRM, { language: 'en' })).language).toBe('en');
  });

  it('links a CRM meeting to an existing lead, with its name', async () => {
    const { insertedId } = await VenueLeadModel.collection.insertOne({ venue_name: 'Cafe Blue' });
    const view = await schedule(OWNER_CRM, { link_kind: 'CRM_LEAD', link_entity_type: 'VENUE_LEAD', link_entity_id: String(insertedId) });
    expect(view.link).toEqual({ kind: 'CRM_LEAD', entity_type: 'VENUE_LEAD', entity_id: String(insertedId), label: 'Cafe Blue' });
    const nameless = await VenueLeadModel.collection.insertOne({});
    expect((await schedule(OWNER_CRM, { link_kind: 'CRM_LEAD', link_entity_type: 'VENUE_LEAD', link_entity_id: String(nameless.insertedId) })).link?.label).toBe('');
    const missing = await errorOf(schedule(OWNER_CRM, { link_kind: 'CRM_LEAD', link_entity_type: 'VENUE_LEAD', link_entity_id: String(new Types.ObjectId()) }));
    expect(missing).toMatchObject({ message: 'That lead does not exist any more.', extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('links an onboarding meeting to its request, by number and person', async () => {
    const onboarding = user(['ONBOARDING_MANAGER'], OWNER);
    const a = await MeetingModel.collection.insertOne({ kind: 'VENUE', request_no: 'VEN-7', contact_name: 'Asha' });
    const b = await MeetingModel.collection.insertOne({ kind: 'HOST', guest: { name: 'Guest G' } });
    const c = await MeetingModel.collection.insertOne({ kind: 'CLUB_ADMIN' });
    const label = async (id: Types.ObjectId) =>
      (await schedule(onboarding, { source: 'ONBOARDING', link_kind: 'ONBOARDING_MEETING', link_entity_id: String(id) })).link?.label;
    expect(await label(a.insertedId)).toBe('VEN-7 · Asha');
    expect(await label(b.insertedId)).toBe('HOST · Guest G');
    expect(await label(c.insertedId)).toBe('CLUB_ADMIN');
    expect(await errorOf(label(new Types.ObjectId()))).toMatchObject({ message: 'That onboarding meeting does not exist any more.' });
  });

  it.each([
    [{ meeting_url: 'https://zoom.us/j/1' }, 'Paste a Google Meet link'],
    [{ consent_confirmed: false }, 'Confirm that everyone in the meeting is told it is recorded.'],
    [{ title: '  ' }, 'Give the meeting a title.'],
    [{ link_kind: 'CRM_LEAD', link_entity_type: 'VENUE_LEAD' }, 'Pick the record this meeting is about.'],
    [{ link_kind: 'CRM_LEAD', link_entity_type: 'PIZZA', link_entity_id: '64b000000000000000000001' }, 'Pick the kind of lead.'],
    [{ link_kind: 'CRM_LEAD', link_entity_id: '64b000000000000000000001' }, 'Pick the kind of lead.'],
    [{ link_kind: 'ONBOARDING_MEETING', link_entity_id: '64b000000000000000000001' }, 'This console cannot link a meeting to that kind of record.'],
  ])('refuses %j', async (input, message) => {
    const error = await errorOf(schedule(OWNER_CRM, input));
    expect(error?.extensions?.code).toBe('BAD_USER_INPUT');
    expect(error?.extensions?.errors?.join(' ')).toContain(message);
  });

  it('refuses a person without the console role, a switched-off console and a full queue', async () => {
    expect(await errorOf(schedule(MEMBER, {}))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(await errorOf(schedule(null as unknown as AuthUser, {}))).toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
    await NotetakerSettingsModel.deleteMany({});
    expect(await errorOf(schedule(OWNER_CRM, {}))).toMatchObject({ message: 'The Notetaker is switched off for this console. Ask Tech to switch it on.' });
    await settingsOn({ max_queue: 1 });
    await createMeeting({ status: 'SCHEDULED' });
    expect(await errorOf(schedule(OWNER_CRM, {}))).toMatchObject({ message: '1 meetings are already waiting for the bot. Try again later.' });
  });
});

describe('who sees and changes what', () => {
  it('lists only the caller’s own meetings in a console without "see all", by tab, record and search', async () => {
    await createMeeting({ source: 'CRM', title: 'Mine done', status: 'COMPLETED', link: { kind: 'CRM_LEAD', entity_type: 'VENUE_LEAD', entity_id: 'L1', label: 'Cafe' } });
    await createMeeting({ source: 'CRM', title: 'Mine later', status: 'SCHEDULED' });
    await createMeeting({ source: 'CRM', title: 'Theirs', owner_id: new Types.ObjectId(OTHER_CRM.id) });
    await createMeeting({ source: 'AI', title: 'AI one' });
    const table = (args: Record<string, unknown>, who = OWNER_CRM) => Q.notetakerMeetingsTable(null, { source: 'CRM', ...args } as never, ctx(who));
    expect((await table({})).rows.map((r) => r.title).sort()).toEqual(['Mine done', 'Mine later']);
    expect((await table({ bucket: 'COMPLETED' })).rows.map((r) => r.title)).toEqual(['Mine done']);
    expect((await table({ link_entity_id: 'L1' })).total).toBe(1);
    expect((await table({ query: { search: 'later' } })).rows[0]).toMatchObject({ title: 'Mine later', events: [] });
    expect((await table({}, TECH)).total).toBe(3);
  });

  it('hides another person’s meeting as missing, and refuses a wrong console', async () => {
    const theirs = await createMeeting({ source: 'CRM', owner_id: new Types.ObjectId(OTHER_CRM.id) });
    const ai = await createMeeting({ source: 'AI' });
    for (const [who, id] of [
      [OWNER_CRM, String(theirs._id)],
      [OWNER_CRM, String(ai._id)],
      [OWNER_CRM, 'not-an-id'],
      [OWNER_CRM, String(new Types.ObjectId())],
    ] as const) {
      expect(await errorOf(Q.notetakerMeeting(null, { id }, ctx(who)))).toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    }
    expect((await Q.notetakerMeeting(null, { id: String(ai._id) }, ctx(AI))).id).toBe(String(ai._id));
    expect((await Q.notetakerMeeting(null, { id: String(theirs._id) }, ctx(TECH))).id).toBe(String(theirs._id));
  });

  it('refuses someone who uses no console’s notetaker before looking a meeting up, whether it exists or not', async () => {
    const meeting = await createMeeting({ source: 'CRM', owner_id: new Types.ObjectId(OWNER_CRM.id) });
    for (const id of [String(meeting._id), String(new Types.ObjectId()), 'not-an-id']) {
      expect(await errorOf(Q.notetakerMeeting(null, { id }, ctx(MEMBER)))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
      expect(await errorOf(M.cancelNotetakerMeeting(null, { id }, ctx(MEMBER)))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    }
    expect((await reloadMeeting(meeting._id)).status).toBe(meeting.status);
  });

  it('lets an Employee manager read, not change, a direct report’s meeting', async () => {
    const managerUser = new Types.ObjectId();
    const reportUser = new Types.ObjectId();
    const { insertedId: managerEmp } = await HrEmployeeModel.collection.insertOne({ user_id: managerUser, name: 'M', employee_code: 'E-1' });
    await HrEmployeeModel.collection.insertOne({ user_id: reportUser, name: 'R', employee_code: 'E-2', job: { manager_id: managerEmp } });
    const standup = await createMeeting({ source: 'EMPLOYEE', owner_id: reportUser });
    const manager = user(['EMPLOYEE'], managerUser);
    expect((await Q.notetakerMeeting(null, { id: String(standup._id) }, ctx(manager))).id).toBe(String(standup._id));
    expect(await errorOf(M.cancelNotetakerMeeting(null, { id: String(standup._id) }, ctx(manager)))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    const loner = user(['EMPLOYEE']);
    expect(await errorOf(Q.notetakerMeeting(null, { id: String(standup._id) }, ctx(loner)))).toMatchObject({ extensions: { code: 'NOT_FOUND' } });
    const hr = user(['HR_MANAGER']);
    expect((await M.cancelNotetakerMeeting(null, { id: String(standup._id) }, ctx(hr))).status).toBe('CANCELLED');
  });
});

describe('the bot’s lifecycle', () => {
  it('takes no meeting while the worker is not ready, and leaves a scheduled one where it was', async () => {
    const m = await createMeeting({ source: 'CRM', status: 'SCHEDULED', scheduled_at: new Date(Date.now() + 86_400_000) });
    workerReason.mockResolvedValue('The meeting worker is not set up yet. Ask Tech to set it up.');
    const refused = { extensions: { code: 'BAD_USER_INPUT' }, message: 'The meeting worker is not set up yet. Ask Tech to set it up.' };
    const before = await NotetakerMeetingModel.countDocuments();
    expect(await errorOf(schedule(OWNER_CRM, {}))).toMatchObject(refused);
    expect(await errorOf(schedule(OWNER_CRM, { scheduled_at: new Date(Date.now() + 3_600_000).toISOString() }))).toMatchObject(refused);
    expect(await NotetakerMeetingModel.countDocuments()).toBe(before);
    expect(await errorOf(M.joinNotetakerNow(null, { id: String(m._id) }, ctx(OWNER_CRM)))).toMatchObject(refused);
    expect((await reloadMeeting(m._id)).status).toBe('SCHEDULED');
    workerReason.mockResolvedValue('');
    expect((await M.joinNotetakerNow(null, { id: String(m._id) }, ctx(OWNER_CRM))).status).toBe('QUEUED');
  });

  it('sends a scheduled meeting now, and refuses one that moved on or whose console is off', async () => {
    const m = await createMeeting({ source: 'CRM', status: 'SCHEDULED', scheduled_at: new Date(Date.now() + 86_400_000) });
    const view = await M.joinNotetakerNow(null, { id: String(m._id) }, ctx(OWNER_CRM));
    expect(view.status).toBe('QUEUED');
    expect(view.events.at(-1)).toMatchObject({ action: 'QUEUED', by: 'Ravi K', note: 'Join now.' });
    expect(await errorOf(M.joinNotetakerNow(null, { id: String(m._id) }, ctx(OWNER_CRM)))).toMatchObject({ message: 'This meeting has moved on meanwhile. Refresh and try again.' });
    await NotetakerSettingsModel.deleteMany({});
    expect(await errorOf(M.joinNotetakerNow(null, { id: String(m._id) }, ctx(OWNER_CRM)))).toMatchObject({ message: 'The Notetaker is switched off for this console.' });
  });

  it('asks a live bot to leave, and cancels one that has not joined', async () => {
    const live = await createMeeting({ source: 'CRM', status: 'RECORDING' });
    expect((await reloadMeeting((await M.stopNotetakerMeeting(null, { id: String(live._id) }, ctx(OWNER_CRM))).id as never)).stop_requested).toBe(true);
    expect(await errorOf(M.cancelNotetakerMeeting(null, { id: String(live._id) }, ctx(OWNER_CRM)))).toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    const queued = await createMeeting({ source: 'CRM', status: 'QUEUED' });
    expect((await M.cancelNotetakerMeeting(null, { id: String(queued._id) }, ctx(OWNER_CRM))).status).toBe('CANCELLED');
    expect(await errorOf(M.stopNotetakerMeeting(null, { id: String(queued._id) }, ctx(OWNER_CRM)))).toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
  });

  it('retries a failed join or failed notes, and nothing else', async () => {
    const failed = await createMeeting({ source: 'CRM', status: 'FAILED', failure_code: 'NOT_ADMITTED', failure_reason: 'x' });
    expect(await M.retryNotetakerMeeting(null, { id: String(failed._id) }, ctx(OWNER_CRM))).toMatchObject({ status: 'QUEUED', failure_reason: '' });
    const t = await TranscriptModel.create({ job_id: new Types.ObjectId(), integration: 'notetaker', provider: 'LOCAL_WHISPER', text: 'We agree', duration_ms: 1000 });
    const notesFailed = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes_status: 'FAILED', segments: [piece(0, { transcript_id: String(t._id) })] });
    expect(await M.retryNotetakerMeeting(null, { id: String(notesFailed._id) }, ctx(OWNER_CRM))).toMatchObject({ notes_status: 'READY', notes: { decisions: ['Start in January'] } });
    const recorded = await createMeeting({ source: 'CRM', status: 'FAILED', segments: [piece(0)] });
    expect(await errorOf(M.retryNotetakerMeeting(null, { id: String(recorded._id) }, ctx(OWNER_CRM)))).toMatchObject({
      message: 'Only a meeting the bot could not join, or whose notes failed, can be tried again.',
    });
  });

  it('writes the notes again only for a finished meeting', async () => {
    const running = await createMeeting({ source: 'CRM', status: 'PROCESSING' });
    expect(await errorOf(M.regenerateNotetakerNotes(null, { id: String(running._id) }, ctx(OWNER_CRM)))).toMatchObject({ message: 'Notes are made once the meeting is over and transcribed.' });
    const t = await TranscriptModel.create({ job_id: new Types.ObjectId(), integration: 'notetaker', provider: 'LOCAL_WHISPER', text: 'Hi', duration_ms: 1000 });
    const done = await createMeeting({ source: 'CRM', status: 'COMPLETED', segments: [piece(0, { transcript_id: String(t._id) })] });
    const view = await M.regenerateNotetakerNotes(null, { id: String(done._id) }, ctx(OWNER_CRM));
    expect(view.notes_status).toBe('READY');
    expect(view.events.at(-1)).toMatchObject({ action: 'NOTES_READY', by: 'Ravi K' });
  });

  it('deletes a meeting that is not live, with everything it holds', async () => {
    const live = await createMeeting({ source: 'CRM', status: 'JOINING' });
    expect(await errorOf(M.deleteNotetakerMeeting(null, { id: String(live._id) }, ctx(OWNER_CRM)))).toMatchObject({ message: 'Stop the bot before deleting this meeting.' });
    const done = await createMeeting({ source: 'CRM', status: 'COMPLETED' });
    expect(await M.deleteNotetakerMeeting(null, { id: String(done._id) }, ctx(OWNER_CRM))).toBe(true);
    expect(await NotetakerMeetingModel.countDocuments({ _id: done._id })).toBe(0);
  });
});

describe('notes, review and the CRM', () => {
  const lead = { kind: 'CRM_LEAD', entity_type: 'VENUE_LEAD', entity_id: '64b000000000000000000777', label: 'Cafe Blue' };

  it('saves edited notes once the meeting is over, validated', async () => {
    const early = await createMeeting({ source: 'CRM', status: 'RECORDING' });
    expect(await errorOf(M.updateNotetakerNotes(null, { id: String(early._id), notes: NOTES }, ctx(OWNER_CRM)))).toMatchObject({ message: 'Notes can be edited once the meeting is over.' });
    const done = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes_status: 'FAILED' });
    expect(await errorOf(M.updateNotetakerNotes(null, { id: String(done._id), notes: { ...NOTES, action_items: [{ text: '' }] } }, ctx(OWNER_CRM)))).toMatchObject({
      extensions: { code: 'BAD_USER_INPUT' },
    });
    const view = await M.updateNotetakerNotes(null, { id: String(done._id), notes: { ...NOTES, action_items: [{ ...NOTES.action_items[0], done: true }] } }, ctx(OWNER_CRM));
    expect(view).toMatchObject({ notes_status: 'READY', notes: { action_items: [{ done: true }] } });
    expect(view.events.at(-1)?.action).toBe('NOTES_EDITED');
  });

  it('marks notes reviewed without touching the CRM unless asked', async () => {
    const none = await createMeeting({ source: 'CRM', status: 'COMPLETED' });
    expect(await errorOf(M.reviewNotetakerNotes(null, { id: String(none._id), save_to_crm: false }, ctx(OWNER_CRM)))).toMatchObject({ message: 'There are no notes to review yet.' });
    const m = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes: NOTES, notes_status: 'READY', link: lead });
    const view = await M.reviewNotetakerNotes(null, { id: String(m._id), save_to_crm: false }, ctx(OWNER_CRM));
    expect(view).toMatchObject({ reviewed_by: 'Ravi K', crm_activity_id: '' });
    expect(createLog).not.toHaveBeenCalled();
  });

  it('plans the rules that wait for the review, and lets the owner cancel and resend a message', async () => {
    const { sources, ...rest } = NOTETAKER_DEFAULTS;
    const rule = { id: 'ops-mail', label: 'Minutes', enabled: true, channel: 'EMAIL', content: 'MOM', targets: ['ops@duncit.com'], include_owner: true, trigger: 'AFTER_REVIEW', schedule: 'DELAY', delay_minutes: 60, at_time: '18:00', whatsapp_campaign: '' };
    await NotetakerSettingsModel.deleteMany({});
    await NotetakerSettingsModel.create({ key: 'default', values: { ...rest, enabled: true, sources: sources.map((s) => (s.source === 'CRM' ? { ...s, deliveries: [rule] } : s)) } });
    const m = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes: NOTES, notes_status: 'READY' });
    await M.reviewNotetakerNotes(null, { id: String(m._id), save_to_crm: false }, ctx(OWNER_CRM));
    const list = await Q.notetakerDeliveries(null, { meeting_id: String(m._id) }, ctx(OWNER_CRM));
    expect(list.map((d) => [d.target, d.status])).toEqual([['ops@duncit.com', 'PENDING'], ['ravi@duncit.com', 'PENDING']]);
    expect(new Date(list[0].run_at).getTime()).toBeGreaterThan(Date.now() + 59 * 60_000);
    const cancelled = await M.cancelNotetakerDelivery(null, { id: list[0].id }, ctx(OWNER_CRM));
    expect(cancelled.status).toBe('CANCELLED');
    expect((await M.retryNotetakerDelivery(null, { id: list[0].id }, ctx(OWNER_CRM))).status).toBe('PENDING');
    expect(await errorOf(Q.notetakerDeliveries(null, { meeting_id: String(m._id) }, ctx(MEMBER)))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(await errorOf(M.cancelNotetakerDelivery(null, { id: list[0].id }, ctx(OTHER_CRM)))).toMatchObject({ extensions: { code: 'NOT_FOUND' } });
  });

  it('still marks the review done when the rules cannot be planned', async () => {
    const m = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes: NOTES, notes_status: 'READY' });
    const error = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const broken = jest.spyOn(NotetakerSettingsModel, 'findOne').mockReturnValueOnce({ lean: async () => { throw new Error('settings down'); } } as never);
    const view = await M.reviewNotetakerNotes(null, { id: String(m._id), save_to_crm: false }, ctx(OWNER_CRM));
    broken.mockRestore();
    expect(view.reviewed_by).toBe('Ravi K');
  });

  it('saves reviewed notes to the lead once, escaped, as the reviewer', async () => {
    const m = await createMeeting({ source: 'CRM', title: 'Pitch <call>', status: 'COMPLETED', notes: NOTES, notes_status: 'READY', link: lead });
    const view = await M.reviewNotetakerNotes(null, { id: String(m._id), save_to_crm: true }, ctx(OWNER_CRM));
    expect(view.crm_activity_id).toBe('log-1');
    expect(view.events.slice(-2).map((e) => e.action)).toEqual(['SAVED_TO_CRM', 'REVIEWED']);
    const [input, actor] = createLog.mock.calls[0];
    expect(actor).toEqual({ id: OWNER_CRM.id, roles: ['CRM_MANAGER'] });
    expect(input).toMatchObject({ entity_type: 'VENUE_LEAD', entity_id: lead.entity_id, summary: 'Meeting notes: Pitch <call>' });
    expect(input.body_html).toContain('Pitch &lt;call&gt;');
    expect(input.body_html).toContain('₹5,000 &lt;monthly&gt;');
    expect(input.body_text).toContain('SUMMARY');
    expect(await errorOf(M.reviewNotetakerNotes(null, { id: String(m._id), save_to_crm: true }, ctx(OWNER_CRM)))).toMatchObject({ message: 'These notes are already in the lead’s activity log.' });
    expect(createLog).toHaveBeenCalledTimes(1);
  });

  it('refuses a CRM save for an unlinked or non-CRM meeting, or a reviewer without CRM rights', async () => {
    const unlinked = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes: NOTES, notes_status: 'READY' });
    expect(await errorOf(M.reviewNotetakerNotes(null, { id: String(unlinked._id), save_to_crm: true }, ctx(OWNER_CRM)))).toMatchObject({
      message: 'Only a CRM meeting linked to a lead can be saved to the CRM.',
    });
    const aiMeeting = await createMeeting({ source: 'AI', status: 'COMPLETED', notes: NOTES, notes_status: 'READY', link: lead });
    expect(await errorOf(M.reviewNotetakerNotes(null, { id: String(aiMeeting._id), save_to_crm: true }, ctx(AI)))).toMatchObject({ extensions: { code: 'BAD_USER_INPUT' } });
    const linked = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes: NOTES, notes_status: 'READY', link: lead });
    expect(await errorOf(M.reviewNotetakerNotes(null, { id: String(linked._id), save_to_crm: true }, ctx(TECH)))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(createLog).not.toHaveBeenCalled();
  });

  it('never writes twice when a save is already running, and frees the claim when the CRM write fails', async () => {
    const m = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes: NOTES, notes_status: 'READY', link: lead });
    jest.spyOn(NotetakerMeetingModel, 'updateOne').mockResolvedValueOnce({ modifiedCount: 0 } as never);
    expect(await errorOf(M.reviewNotetakerNotes(null, { id: String(m._id), save_to_crm: true }, ctx(OWNER_CRM)))).toMatchObject({ message: 'These notes are already being saved to the CRM.' });
    createLog.mockRejectedValueOnce(new Error('Lead not found'));
    expect(await errorOf(M.reviewNotetakerNotes(null, { id: String(m._id), save_to_crm: true }, ctx(OWNER_CRM)))).toMatchObject({ message: 'Lead not found' });
    expect(await reloadMeeting(m._id)).toMatchObject({ crm_activity_id: '', reviewed_at: null });
  });
});

describe('reading a meeting', () => {
  it('returns the transcript, searched, and an export', async () => {
    const t = await TranscriptModel.create({
      job_id: new Types.ObjectId(),
      integration: 'notetaker',
      provider: 'LOCAL_WHISPER',
      segments: [
        { start_ms: 0, end_ms: 1000, text: 'Hello' },
        { start_ms: 2000, end_ms: 3000, text: 'Budget is fine' },
      ],
    });
    const m = await createMeeting({ source: 'CRM', status: 'COMPLETED', notes: NOTES, segments: [piece(0, { transcript_id: String(t._id) })] });
    const id = String(m._id);
    expect(await Q.notetakerTranscript(null, { id, search: 'budget' }, ctx(OWNER_CRM))).toEqual([{ start_ms: 2000, end_ms: 3000, speaker: '', text: 'Budget is fine' }]);
    expect(await Q.notetakerTranscript(null, { id }, ctx(OWNER_CRM))).toHaveLength(2);
    const doc = await Q.notetakerExport(null, { id, format: 'MARKDOWN' }, ctx(OWNER_CRM));
    expect(doc).toContain('# Weekly sync');
    expect(doc).toContain('[00:00:02] Budget is fine');
  });
});

describe('availability, settings and health', () => {
  it('tells a console why the Notetaker is off', async () => {
    const on = await Q.notetakerAvailability(null, { source: 'CRM' }, ctx(OWNER_CRM));
    expect(on).toEqual({ enabled: true, reason: '', bot_name: 'Duncit CRM Note Taker', calendar_connected: false, calendar_email: '', calendar_auto_join: false, sees_all: false });
    expect((await Q.notetakerAvailability(null, { source: 'CRM' }, ctx(TECH))).sees_all).toBe(true);
    await NotetakerSettingsModel.updateOne({ key: 'default' }, { $set: { 'values.sources': NOTETAKER_DEFAULTS.sources.map((s) => ({ ...s, enabled: s.source !== 'CRM' })) } });
    expect((await Q.notetakerAvailability(null, { source: 'CRM' }, ctx(OWNER_CRM))).reason).toBe('The Notetaker is switched off for this console. Ask Tech to switch it on.');
    await NotetakerSettingsModel.updateOne({ key: 'default' }, { $set: { 'values.enabled': false } });
    expect(await Q.notetakerAvailability(null, { source: 'CRM' }, ctx(OWNER_CRM))).toMatchObject({ enabled: false, reason: 'The Notetaker is switched off. Ask Tech to switch it on.' });
    expect(await errorOf(Q.notetakerAvailability(null, { source: 'AI' }, ctx(OWNER_CRM)))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
  });

  it('keeps a console off, with the reason, while the worker is not ready, and does not ask the worker when it is switched off', async () => {
    workerReason.mockResolvedValue('The meeting worker is not answering right now. Try again in a few minutes.');
    expect(await Q.notetakerAvailability(null, { source: 'CRM' }, ctx(OWNER_CRM))).toMatchObject({ enabled: false, reason: 'The meeting worker is not answering right now. Try again in a few minutes.' });
    expect(workerReason).toHaveBeenCalledTimes(1);
    await NotetakerSettingsModel.updateOne({ key: 'default' }, { $set: { 'values.enabled': false } });
    expect(await Q.notetakerAvailability(null, { source: 'CRM' }, ctx(OWNER_CRM))).toMatchObject({ enabled: false, reason: 'The Notetaker is switched off. Ask Tech to switch it on.' });
    expect(workerReason).toHaveBeenCalledTimes(1);
  });

  it('lets only Tech read and change the settings and read the health', async () => {
    expect(await errorOf(Promise.resolve().then(() => Q.notetakerSettings(null, null, ctx(AI))))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(await errorOf(Promise.resolve().then(() => Q.notetakerHealth(null, null, ctx(OWNER_CRM))))).toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    const read = await Q.notetakerSettings(null, null, ctx(TECH));
    expect(read.updated_at).toEqual(expect.any(String));
    const { updated_at: _ignored, ...values } = read;
    const saved = await M.updateNotetakerSettings(null, { input: { ...values, max_queue: 5 } }, ctx(TECH));
    expect(saved.max_queue).toBe(5);
    await NotetakerSettingsModel.deleteMany({});
    expect((await Q.notetakerSettings(null, null, ctx(TECH))).updated_at).toBeNull();
    const health = await Q.notetakerHealth(null, null, ctx(TECH));
    expect(health).toMatchObject({ worker_configured: false, paused: true });
  });
});
