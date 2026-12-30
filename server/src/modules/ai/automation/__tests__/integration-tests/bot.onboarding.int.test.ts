/**
 * The OpenWA bot's onboarding step, against a real database: a whole WhatsApp
 * application — type, category, survey, email proof, day, slot, booking — then
 * status, reschedule and cancel on the sender's own number. The email grant is
 * held server-side, never in the run's variables; a test without delivery only
 * previews a write; the OpenWA switch stops every step.
 * Only the transports, the captcha and MSG91 are faked.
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
jest.mock('@services/email/email.service', () => {
  const actual = jest.requireActual('@services/email/email.service');
  return Object.fromEntries(Object.entries(actual).map(([k, v]) => [k, typeof v === 'function' ? jest.fn().mockResolvedValue({}) : v]));
});

import { Types } from 'mongoose';
import { CategoryModel } from '@modules/pods/category/category.model';
import { deliverOtp } from '@modules/platform/otp/otp.delivery';
import { holdRunAccountCode } from '@modules/platform/e2eRun/e2eRun.codes';
import { commPreferenceService } from '@modules/access/commPreference/commPreference.service';
import { runtimeMsg91Credentials } from '@modules/platform/msg91/msg91.gateway';
import { MeetingModel } from '@modules/survey/meeting.model';
import { surveyService } from '@modules/survey/survey.service';
import { onboardingEngine } from '@modules/survey/integration/onboardingEngine';
import {
  OnboardingChannelProofModel,
  OnboardingIntegrationLogModel,
  OnboardingIntegrationModel,
  OnboardingSlotLockModel,
} from '@modules/survey/integration/onboardingIntegration.model';
import type { IAutomationRun } from '../../automation.model';
import type { StepContext, StepResult } from '../../automation.types';
import { onboardingActionStep } from '../../bot/bot.onboarding';

const deliver = deliverOtp as jest.Mock;
const lastCode = () => deliver.mock.calls.at(-1)?.[0].code as string;
const SENDER = '919876543210';

jest.setTimeout(60_000);

/** One conversation: a run on the sender's number whose variables carry from step to step. */
function conversation(phone = SENDER) {
  const run = { _id: new Types.ObjectId(), flow_name: 'Duncit Onboarding Assistant', contact: { name: 'Asha', phone } } as unknown as IAutomationRun;
  let vars: Record<string, unknown> = {};
  const step = async (action: string, reply = '', opts: { live?: boolean; data?: Record<string, unknown> } = {}): Promise<StepResult> => {
    const ctx: StepContext = {
      run,
      node: { id: `n-${action}`, kind: 'onboarding_action', x: 0, y: 0, data: { action, ...opts.data } },
      vars: { ...vars, message: { text: reply } },
      live: opts.live ?? true,
      test: false,
    };
    const result = await onboardingActionStep(ctx);
    if (result.vars) vars = result.vars;
    return result;
  };
  const state = () => (vars.onboarding ?? {}) as Record<string, unknown>;
  const set = (patch: Record<string, unknown>) => {
    vars = { ...vars, onboarding: { ...state(), ...patch } };
  };
  return { run, step, state, set };
}

beforeAll(async () => {
  await OnboardingSlotLockModel.createIndexes();
});

beforeEach(() => {
  jest.clearAllMocks();
  (holdRunAccountCode as jest.Mock).mockResolvedValue(false);
  deliver.mockImplementation(({ medium }: { medium: string }) => Promise.resolve({ medium, status: 'SENT', reason: '' }));
  (commPreferenceService.allowedPhoneMediums as jest.Mock).mockImplementation((_n: string, m: string[]) => Promise.resolve(m));
  (runtimeMsg91Credentials as jest.Mock).mockResolvedValue(null);
});

describe('picking a type and a category', () => {
  it('offers the types as a numbered menu and takes a reply by number', async () => {
    const chat = conversation();
    expect(await chat.step('list_kinds')).toMatchObject({ handle: 'next', status: 'OK' });
    expect(String(chat.state().kinds_menu)).toMatch(/^1\. \S/);
    expect(await chat.step('pick_kind', 'banana')).toMatchObject({ handle: 'invalid' });
    expect(chat.state().error).toBe('Please reply with one of the numbers shown.');
    expect(await chat.step('pick_kind', '4')).toMatchObject({ handle: 'ok' });
    expect(chat.state()).toMatchObject({ kind: 'CLUB_ADMIN', error: '' });
  });

  it('walks the taxonomy one level at a time and stops when every level is picked', async () => {
    const chat = conversation();
    chat.set({ kind: 'HOST' });
    expect(await chat.step('list_categories')).toMatchObject({ handle: 'none' });

    const art = await CategoryModel.create({ name: 'Art', slug: 'art', level: 'SUPER', is_active: true });
    const paint = await CategoryModel.create({ name: 'Painting', slug: 'painting', level: 'CATEGORY', parent_id: art._id, is_active: true });
    await CategoryModel.create({ name: 'Oils', slug: 'oils', level: 'SUB', parent_id: paint._id, is_active: true });

    expect(await chat.step('list_categories')).toMatchObject({ handle: 'ok' });
    expect(chat.state()).toMatchObject({ categories_menu: '1. Art', category_level: 'SUPER' });
    await chat.step('pick_category', 'art');
    await chat.step('list_categories');
    await chat.step('pick_category', '1');
    await chat.step('list_categories');
    await chat.step('pick_category', 'oils');
    expect(chat.state()).toMatchObject({ super_category_id: String(art._id), category_id: String(paint._id), category_name: 'Oils' });
    expect(await chat.step('list_categories')).toMatchObject({ handle: 'none', detail: 'Every category level is picked' });
  });
});

describe('the survey', () => {
  it('asks each question in turn, checks each answer and finishes', async () => {
    await surveyService.create({
      kind: 'CLUB_ADMIN',
      questions: [
        { type: 'SECTION', label: 'About you' },
        { type: 'MCQ', label: 'Club size', options: ['Small', 'Big'], required: true },
        { type: 'MCQ', label: 'Days', options: ['Sat', 'Sun'], multi: true, required: true },
        { type: 'MCQ', label: 'Paid?', options: ['Yes', 'No'] },
        { type: 'TEXT', label: 'Club name', required: true },
        { type: 'TEXT', label: 'Anything else?' },
      ],
    });
    const chat = conversation();
    chat.set({ kind: 'CLUB_ADMIN' });
    expect(await chat.step('survey_step')).toMatchObject({ handle: 'ask' });
    expect(chat.state().question).toBe('Club size\n1. Small\n2. Big');
    expect(await chat.step('survey_step', 'huge')).toMatchObject({ handle: 'invalid' });
    expect(await chat.step('survey_step', '2')).toMatchObject({ handle: 'ask' });
    expect(await chat.step('survey_step', '1, 9')).toMatchObject({ handle: 'invalid' });
    expect(await chat.step('survey_step', 'sat sun')).toMatchObject({ handle: 'ask' });
    expect(await chat.step('survey_step', 'maybe')).toMatchObject({ handle: 'ask' });
    expect(await chat.step('survey_step', '')).toMatchObject({ handle: 'invalid' });
    expect(await chat.step('survey_step', 'Lucknow Readers')).toMatchObject({ handle: 'ask' });
    expect(await chat.step('survey_step', '')).toMatchObject({ handle: 'done', detail: '5 questions answered' });
    const answers = chat.state().answers as Array<Record<string, unknown>>;
    expect(answers.map((a) => ((a.values as string[]).length ? a.values : a.value))).toEqual(['Big', ['Sat', 'Sun'], null, 'Lucknow Readers', null]);
  });

  it('is done at once for a type with no survey', async () => {
    const chat = conversation();
    chat.set({ kind: 'FREELANCER' });
    expect(await chat.step('survey_step')).toMatchObject({ handle: 'done', detail: '0 questions answered' });
  });
});

describe('a whole WhatsApp application', () => {
  async function upToSlot(chat = conversation()) {
    chat.set({ kind: 'CLUB_ADMIN', name: 'Asha Rao', email: 'asha@example.com' });
    expect(await chat.step('send_email_code')).toMatchObject({ handle: 'ok' });
    expect(await chat.step('verify_email_code', lastCode().split('').join(' '))).toMatchObject({ handle: 'ok' });
    expect(await chat.step('list_dates')).toMatchObject({ handle: 'ok' });
    expect(await chat.step('pick_date', '1')).toMatchObject({ handle: 'ok' });
    expect(String(chat.state().slots_menu)).toMatch(/^1\. /);
    expect(await chat.step('pick_slot', '1')).toMatchObject({ handle: 'ok' });
    return chat;
  }

  it('books on the sender’s number with the email proved in the chat, holding the grant server-side', async () => {
    const chat = await upToSlot();
    expect(chat.state()).toMatchObject({ email_code_sent: 'yes', email_verified: 'yes', has_account: 'no' });
    expect(JSON.stringify(chat.state())).not.toMatch(/token/i);
    expect(await OnboardingChannelProofModel.findOne({ run_id: String(chat.run._id) }).lean()).toMatchObject({ phone: SENDER, email: 'asha@example.com', token: expect.any(String) });

    const booked = await chat.step('book');
    expect(booked).toMatchObject({ handle: 'ok', detail: expect.stringMatching(/^Booked DUN-/) });
    expect(chat.state()).toMatchObject({ status: 'REQUESTED', booked_as: 'GUEST', kind: 'CLUB_ADMIN' });
    const row = await MeetingModel.findOne({ request_no: chat.state().request_no }).lean();
    expect(row).toMatchObject({ source: 'WHATSAPP', guest: expect.objectContaining({ phone_extension: '+91', phone_number: '9876543210' }) });
    expect(await OnboardingChannelProofModel.countDocuments()).toBe(0);
    expect(await OnboardingIntegrationLogModel.countDocuments({ kind: 'BOT_SESSION', correlation_id: String(chat.run._id) })).toBeGreaterThan(5);
  });

  it('refuses to book before the email is proved in this conversation', async () => {
    const chat = conversation();
    chat.set({ kind: 'CLUB_ADMIN', name: 'Asha Rao', requested_at: '2030-01-01T05:30:00.000Z' });
    expect(await chat.step('book')).toMatchObject({ handle: 'failed', detail: 'The email is not verified in this conversation' });
  });

  it('tells the applicant a wrong code, and a day that filled up', async () => {
    const chat = conversation();
    chat.set({ kind: 'CLUB_ADMIN', name: 'Asha Rao', email: 'asha@example.com' });
    await chat.step('send_email_code');
    expect(await chat.step('verify_email_code', lastCode() === '000000' ? '111111' : '000000')).toMatchObject({ handle: 'invalid' });
    await chat.step('list_dates');
    const spy = jest.spyOn(onboardingEngine, 'slots').mockResolvedValueOnce([]);
    expect(await chat.step('pick_date', '1')).toMatchObject({ handle: 'invalid', detail: 'That day just filled up' });
    expect(await chat.step('pick_date', '99')).toMatchObject({ handle: 'invalid' });
    spy.mockRestore();
  });

  it('reads the status, moves and cancels on the sender’s number', async () => {
    const chat = await upToSlot();
    await chat.step('book');
    const fresh = conversation();
    expect(await fresh.step('status')).toMatchObject({ handle: 'found' });
    expect(fresh.state()).toMatchObject({ has_meeting: 'yes', status: 'REQUESTED', kind: 'CLUB_ADMIN' });
    expect(await conversation('919000000000').step('status')).toMatchObject({ handle: 'none' });

    // Late in the day the first listed date can be down to one slot: take a day with two.
    const day = (await onboardingEngine.dates('CLUB_ADMIN')).find((row) => row.available_slots >= 2)?.date;
    expect(day).toBeDefined();
    const slots = await onboardingEngine.slots('CLUB_ADMIN', String(day));
    fresh.set({ requested_at: slots[1].start_at, reason: 'My office meeting moved' });
    expect(await fresh.step('reschedule')).toMatchObject({ handle: 'ok', detail: expect.stringMatching(/^Moved to /) });
    // A reason already given is refused, so the cancel reads its own reason from the reply.
    fresh.set({ reason: '' });
    expect(await fresh.step('cancel', 'Plans changed this month', { data: {} })).toMatchObject({ handle: 'ok' });
    expect(await fresh.step('cancel', 'Trying again')).toMatchObject({ handle: 'failed' });
  });

  it('reads the reply from a configured input instead of the message', async () => {
    const chat = conversation();
    await chat.step('list_kinds');
    chat.set({ typed: '2' });
    expect(await chat.step('pick_kind', 'ignored', { data: { input: '{{onboarding.typed}}' } })).toMatchObject({ handle: 'ok' });
    expect(chat.state().kind).toBe('HOST');
  });
});

describe('guards', () => {
  it('previews a write in a test without delivery: nothing sent, nothing stored', async () => {
    const chat = conversation();
    chat.set({ kind: 'CLUB_ADMIN', name: 'Asha', email: 'asha@example.com' });
    for (const action of ['send_email_code', 'verify_email_code', 'book', 'reschedule', 'cancel']) {
      const result = await chat.step(action, '123456', { live: false });
      expect(result).toMatchObject({ status: 'OK', detail: `Would run "${action}" (test — nothing sent or booked)` });
    }
    expect(deliver).not.toHaveBeenCalled();
    expect(await OnboardingChannelProofModel.countDocuments()).toBe(0);
  });

  it('fails an unknown action, and asks for the type before a step that needs it', async () => {
    const chat = conversation();
    expect(await chat.step('drop_tables')).toMatchObject({ handle: 'next', status: 'FAILED' });
    expect(await chat.step('list_dates')).toMatchObject({ handle: 'none', detail: 'Pick the onboarding type first' });
    expect(chat.state().error).toBe('Pick the onboarding type first');
    expect(await OnboardingIntegrationLogModel.findOne({ kind: 'BOT_SESSION', status: 'FAILED' }).lean()).toMatchObject({ event_type: 'bot.list_dates', source: 'WHATSAPP' });
  });

  it('stops every step while the OpenWA integration is switched off', async () => {
    await OnboardingIntegrationModel.create({ key: 'OPENWA', kind: 'OPENWA', name: 'OpenWA (WhatsApp)', enabled: false });
    const chat = conversation();
    expect(await chat.step('list_kinds')).toMatchObject({ handle: 'next', detail: expect.stringMatching(/switched off/) });
    chat.set({ kind: 'HOST' });
    expect(await chat.step('book')).toMatchObject({ handle: 'failed' });
    expect(await chat.step('status')).toMatchObject({ handle: 'none' });
  });
});
