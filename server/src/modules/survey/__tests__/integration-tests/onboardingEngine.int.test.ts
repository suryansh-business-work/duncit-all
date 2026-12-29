/**
 * The centralized onboarding engine against a real database: the taxonomy,
 * survey and availability it serves every channel, the email proof, booking
 * through the website's own booking, an applicant's status by proof, phone or
 * reference, a guest's reschedule and cancel, the per-channel switch and the
 * slot claim that stops two channels booking one instant.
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
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { deliverOtp } from '@modules/platform/otp/otp.delivery';
import { holdRunAccountCode } from '@modules/platform/e2eRun/e2eRun.codes';
import { commPreferenceService } from '@modules/access/commPreference/commPreference.service';
import { runtimeMsg91Credentials } from '@modules/platform/msg91/msg91.gateway';
import { earnMeetingOtp } from '../../earnMeeting.otp';
import { MeetingModel } from '../../meeting.model';
import { meetingService } from '../../meeting.service';
import { surveyService } from '../../survey.service';
import { assertChannelOn, onboardingEngine } from '../../integration/onboardingEngine';
import { OnboardingIntegrationLogModel, OnboardingIntegrationModel, OnboardingSlotLockModel } from '../../integration/onboardingIntegration.model';
import { withSlotLock } from '../../integration/onboardingSlotLock';

const deliver = deliverOtp as jest.Mock;
const lastCode = () => deliver.mock.calls.at(-1)?.[0].code as string;
const PHONE = { phone_extension: '+91', phone_number: '9876543210' };

jest.setTimeout(60_000);

function present<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`expected ${what} to exist`);
  return value;
}

async function proveEmail(email = 'asha@example.com', name = 'Asha Rao') {
  await onboardingEngine.requestEmailCode({ name, email }, 'API');
  return (await onboardingEngine.verifyEmailCode({ email, code: lastCode() })).token;
}

async function freeSlotStarts(kind = 'CLUB_ADMIN') {
  // A reschedule needs a second free slot on the same day: late in the day the
  // first listed date can be down to one, so take the first day with two.
  const dates = await onboardingEngine.dates(kind);
  const day = present(dates.find((row) => row.available_slots >= 2), 'a day with two free slots');
  return (await onboardingEngine.slots(kind, day.date)).map((slot) => slot.start_at);
}

async function bookGuest(email = 'asha@example.com', kind = 'CLUB_ADMIN', slotIndex = 0) {
  const starts = await freeSlotStarts(kind);
  return onboardingEngine.book({ kind, email_token: await proveEmail(email), name: 'Asha Rao', ...PHONE, requested_at: starts[slotIndex] }, 'API');
}

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (err) {
    return (err as { extensions?: { code?: string } }).extensions?.code;
  }
  throw new Error('expected the call to be refused');
};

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

describe('what the engine serves every channel', () => {
  it('lists every onboarding type with its display name', () => {
    const kinds = onboardingEngine.kinds();
    expect(kinds.map((row) => row.kind)).toEqual(['VENUE', 'HOST', 'ECOMM', 'CLUB_ADMIN', 'FREELANCER']);
    expect(kinds.every((row) => row.label.length > 0)).toBe(true);
  });

  it('walks the active taxonomy one level at a time, in the portal’s order', async () => {
    const music = await CategoryModel.create({ name: 'Music', slug: 'music', level: 'SUPER', is_active: true, sort_order: 2 });
    await CategoryModel.create({ name: 'Art', slug: 'art', level: 'SUPER', is_active: true, sort_order: 1 });
    await CategoryModel.create({ name: 'Hidden', slug: 'hidden', level: 'SUPER', is_active: false, sort_order: 0 });
    await CategoryModel.create({ name: 'Guitar', slug: 'guitar', level: 'CATEGORY', parent_id: music._id, is_active: true });

    expect((await onboardingEngine.categories()).map((row) => row.name)).toEqual(['Art', 'Music']);
    expect(await onboardingEngine.categories(String(music._id))).toEqual([
      expect.objectContaining({ name: 'Guitar', slug: 'guitar', level: 'CATEGORY', parent_id: String(music._id) }),
    ]);
    expect(await codeOf(onboardingEngine.categories('not-an-id'))).toBe('BAD_USER_INPUT');
  });

  it('resolves the survey the website would, and refuses an unknown type', async () => {
    expect(await onboardingEngine.survey('VENUE')).toBeFalsy();
    await surveyService.create({ kind: 'VENUE', questions: [{ type: 'TEXT', label: 'Seats?', required: true }] });
    expect(await onboardingEngine.survey('VENUE')).toMatchObject({ kind: 'VENUE', questions: [expect.objectContaining({ label: 'Seats?' })] });
    expect(await codeOf(onboardingEngine.survey('PIRATE'))).toBe('BAD_USER_INPUT');
  });

  it('returns the saved availability and holidays', async () => {
    await meetingService.addHoliday({ date: '2030-01-26', name: 'Republic Day' });
    const settings = await onboardingEngine.settings();
    expect(settings.availability).toMatchObject({ timezone_offset_minutes: expect.any(Number) });
    expect(settings.holidays).toEqual([expect.objectContaining({ name: 'Republic Day' })]);
  });

  it('groups free slots into days and lists a day’s slots, leaving holidays out', async () => {
    const dates = await onboardingEngine.dates('HOST');
    expect(dates.length).toBeGreaterThan(1);
    const [first, second] = dates;
    const slots = await onboardingEngine.slots('HOST', first.date);
    expect(slots).toHaveLength(first.available_slots);
    expect(slots.every((slot) => slot.date === first.date && slot.time.length > 0)).toBe(true);

    await meetingService.addHoliday({ date: first.date, name: 'Closed' });
    const after = (await onboardingEngine.dates('HOST')).map((row) => row.date);
    expect(after).not.toContain(first.date);
    expect(after).toContain(second.date);
    expect(await onboardingEngine.slots('HOST', first.date)).toEqual([]);
  });

  it('refuses a malformed date or an unknown type', async () => {
    expect(await codeOf(onboardingEngine.slots('HOST', '09/12/2026'))).toBe('BAD_USER_INPUT');
    expect(await codeOf(onboardingEngine.slots('HOST', 20261209))).toBe('BAD_USER_INPUT');
    expect(await codeOf(onboardingEngine.dates('NOPE'))).toBe('BAD_USER_INPUT');
  });
});

describe('the email proof', () => {
  it('never echoes the code on a channel, even with no mailer, and logs the send masked', async () => {
    deliver.mockResolvedValueOnce({ medium: 'EMAIL', status: 'STUBBED', reason: 'no mailer' });
    const issued = await onboardingEngine.requestEmailCode({ name: 'Asha Rao', email: 'asha@example.com' }, 'WHATSAPP');
    expect(issued.test_code).toBeNull();
    const log = present(await OnboardingIntegrationLogModel.findOne({ kind: 'EMAIL' }).lean(), 'the email log');
    expect(log).toMatchObject({ source: 'WHATSAPP', event_type: 'onboarding.email.verification', summary: 'Verification code emailed to a***@example.com' });
  });

  it('turns the right code into a grant', async () => {
    await onboardingEngine.requestEmailCode({ name: 'Asha Rao', email: 'asha@example.com' }, 'API');
    await expect(onboardingEngine.verifyEmailCode({ email: 'asha@example.com', code: lastCode() })).resolves.toMatchObject({ token: expect.any(String), has_account: false });
  });
});

describe('booking and status', () => {
  it('books through the website booking and returns the applicant’s view, tagged with the channel', async () => {
    const { booked_as, status } = await bookGuest();
    expect(booked_as).toBe('GUEST');
    expect(status).toMatchObject({ kind: 'CLUB_ADMIN', status: 'REQUESTED', source: 'API', approval_status: 'NONE', meeting_link: null, reschedule_count: 0 });
    expect(present(status, 'status').request_no).toMatch(/^DUN-/);
    expect(present(status, 'status').slot_date.length).toBeGreaterThan(0);
  });

  it('finds an applicant’s meetings by a proved email, a WhatsApp number or the reference', async () => {
    const { status } = await bookGuest();
    const ref = present(present(status, 'status').request_no, 'request no');

    const mine = await onboardingEngine.statusByEmailProof(await proveEmail());
    expect(mine.map((row) => row.request_no)).toEqual([ref]);
    expect((await onboardingEngine.statusByPhone('+91 98765 43210')).map((row) => row.request_no)).toEqual([ref]);
    expect(await onboardingEngine.statusByPhone('919999999999')).toEqual([]);
    expect(await codeOf(onboardingEngine.statusByPhone('12345'))).toBe('BAD_USER_INPUT');

    expect(await onboardingEngine.statusByRequestNo(` ${ref.toLowerCase()} `)).toMatchObject({ request_no: ref });
    expect(await onboardingEngine.statusByRequestNo('DUN-HOST-999999')).toBeNull();
    expect(await codeOf(onboardingEngine.statusByRequestNo('   '))).toBe('BAD_USER_INPUT');
  });

  it('finds an account holder’s own meetings by their proved email', async () => {
    const user = await UserModel.create({ auth: { email: 'held@example.com' }, profile: { first_name: 'Held' } });
    await MeetingModel.create({ kind: 'HOST', user_id: user._id, requested_at: new Date('2030-03-01T05:30:00Z'), status: 'REQUESTED', request_no: 'DUN-HOST-000777' });
    const rows = await onboardingEngine.statusByEmailProof(await proveEmail('held@example.com', 'Held One'));
    expect(rows.map((row) => row.request_no)).toEqual(['DUN-HOST-000777']);
  });

  it('shows the meeting link only once staff confirmed the call', async () => {
    const at = new Date('2030-03-01T05:30:00Z');
    await MeetingModel.create({ kind: 'HOST', user_id: null, requested_at: at, status: 'REQUESTED', request_no: 'DUN-HOST-000101', meeting_link: 'https://meet.example/x' });
    expect(await onboardingEngine.statusByRequestNo('DUN-HOST-000101')).toMatchObject({ meeting_link: null, slot_at: at.toISOString() });
    await MeetingModel.updateOne({ request_no: 'DUN-HOST-000101' }, { status: 'SCHEDULED', scheduled_at: at });
    expect(await onboardingEngine.statusByRequestNo('DUN-HOST-000101')).toMatchObject({ status: 'SCHEDULED', meeting_link: 'https://meet.example/x' });
  });
});

describe('a guest moves or cancels their own meeting', () => {
  it('reschedules with an email grant and spends the grant', async () => {
    await bookGuest();
    const starts = await freeSlotStarts();
    const token = await proveEmail();
    const moved = await onboardingEngine.reschedule({ emailToken: token }, 'CLUB_ADMIN', starts[1], 'A work trip came up that morning');
    expect(moved).toMatchObject({ status: 'REQUESTED', reschedule_count: 1, slot_at: starts[1], source: 'API' });
    expect(await MeetingModel.countDocuments({ status: 'CANCELLED', cancel_reason: 'Superseded by reschedule' })).toBe(1);
    // The same grant moves nothing twice.
    await expect(onboardingEngine.cancel({ emailToken: token }, 'CLUB_ADMIN', 'Cannot make it at all')).rejects.toThrow();
  });

  it('cancels on the verified WhatsApp sender', async () => {
    await bookGuest();
    const cancelled = await onboardingEngine.cancel({ whatsappPhone: '919876543210' }, 'CLUB_ADMIN', 'Plans changed for the month');
    expect(cancelled).toMatchObject({ status: 'CANCELLED', cancel_reason: 'Plans changed for the month' });
  });

  it('refuses when nothing active is found, and when a row has no applicant on record', async () => {
    expect(await codeOf(onboardingEngine.cancel({ whatsappPhone: '919876543210' }, 'HOST', 'No reason given here'))).toBe('NOT_FOUND');
    await MeetingModel.create({ kind: 'HOST', user_id: null, contact_phone: '+91 9876543210', requested_at: new Date('2030-03-01T05:30:00Z'), status: 'REQUESTED' });
    expect(await codeOf(onboardingEngine.cancel({ whatsappPhone: '919876543210' }, 'HOST', 'Plans changed for me'))).toBe('NOT_FOUND');
    expect(await codeOf(onboardingEngine.cancel({ whatsappPhone: '919876543210' }, 'MARS', 'x'))).toBe('BAD_USER_INPUT');
  });

  it('returns nothing when the move produced no row', async () => {
    await bookGuest();
    const spy = jest.spyOn(meetingService, 'cancelFor').mockResolvedValueOnce(null);
    expect(await onboardingEngine.cancel({ whatsappPhone: '919876543210' }, 'CLUB_ADMIN', 'Plans changed again')).toBeNull();
    spy.mockRestore();
  });
});

describe('the channel switch', () => {
  it('lets an unconfigured or enabled channel through and refuses a switched-off one', async () => {
    await expect(assertChannelOn('OPENWA')).resolves.toBeUndefined();
    await OnboardingIntegrationModel.create({ key: 'OPENWA', kind: 'OPENWA', name: 'OpenWA (WhatsApp)', enabled: true });
    await expect(assertChannelOn('OPENWA')).resolves.toBeUndefined();
    await OnboardingIntegrationModel.updateOne({ key: 'OPENWA' }, { enabled: false });
    await expect(assertChannelOn('OPENWA')).rejects.toMatchObject({
      message: 'The OpenWA (WhatsApp) integration is switched off in Onboarding settings',
      extensions: { code: 'FORBIDDEN' },
    });
  });
});

describe('the slot claim', () => {
  const at = '2030-05-01T05:30:00.000Z';

  it('lets one booking of an instant through at a time, and frees it afterwards', async () => {
    let release: () => void = () => undefined;
    const holding = withSlotLock(at, () => new Promise<string>((resolve) => (release = () => resolve('first'))));
    await new Promise((resolve) => setTimeout(resolve, 50));
    await expect(withSlotLock(at, async () => 'second')).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    release();
    await expect(holding).resolves.toBe('first');
    expect(await OnboardingSlotLockModel.countDocuments()).toBe(0);
    await expect(withSlotLock(at, async () => 'third')).resolves.toBe('third');
  });

  it('frees the claim when the booking fails, and clears one a crashed process left behind', async () => {
    await expect(withSlotLock(at, async () => Promise.reject(new Error('refused')))).rejects.toThrow('refused');
    expect(await OnboardingSlotLockModel.countDocuments()).toBe(0);
    await OnboardingSlotLockModel.create({ slot_ms: Date.parse(at), expires_at: new Date(Date.now() - 1_000) });
    await expect(withSlotLock(at, async () => 'after crash')).resolves.toBe('after crash');
  });

  it('runs an unparseable instant straight through, for the booking checks to refuse', async () => {
    await expect(withSlotLock('not a date', async () => 'checked inside')).resolves.toBe('checked inside');
    expect(await OnboardingSlotLockModel.countDocuments()).toBe(0);
  });

  it('keeps the work’s result when releasing the claim fails, and logs the release', async () => {
    const realDelete = OnboardingSlotLockModel.deleteOne.bind(OnboardingSlotLockModel);
    let calls = 0;
    const spy = jest.spyOn(OnboardingSlotLockModel, 'deleteOne').mockImplementation(((...args: Parameters<typeof realDelete>) => {
      calls += 1;
      return calls === 2 ? Promise.reject(new Error('socket closed')) : realDelete(...args);
    }) as never);
    await expect(withSlotLock(at, async () => 'booked')).resolves.toBe('booked');
    expect(logs.server.warn).toHaveBeenCalledWith('onboarding', 'slotUnlock', expect.objectContaining({ slot: Date.parse(at) }));
    spy.mockRestore();
  });

  it('passes on a database error that is not a duplicate claim', async () => {
    const spy = jest.spyOn(OnboardingSlotLockModel, 'create').mockRejectedValueOnce(new Error('disk full') as never);
    await expect(withSlotLock(at, async () => 'never')).rejects.toThrow('disk full');
    spy.mockRestore();
  });

  it('books exactly one of two applicants racing for the same slot across channels', async () => {
    const [slot] = await freeSlotStarts();
    const a = await proveEmail('a@example.com', 'Asha Rao');
    const b = await proveEmail('b@example.com', 'Bina Rao');
    const results = await Promise.allSettled([
      onboardingEngine.book({ kind: 'CLUB_ADMIN', email_token: a, name: 'Asha Rao', ...PHONE, requested_at: slot }, 'WEBSITE'),
      onboardingEngine.book({ kind: 'CLUB_ADMIN', email_token: b, name: 'Bina Rao', phone_extension: '+91', phone_number: '9876500000', requested_at: slot }, 'WHATSAPP'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(refused?.reason.extensions.code).toBe('CONFLICT');
    expect(await MeetingModel.countDocuments({ requested_at: new Date(slot) })).toBe(1);
  });
});

it('keeps the generated ids of the engine’s output plain strings', async () => {
  const { status } = await bookGuest();
  expect(Types.ObjectId.isValid(present(status, 'status').meeting_id)).toBe(true);
});
