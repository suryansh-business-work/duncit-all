/**
 * The meeting service telling the integration layer what happened, and keeping
 * AiSensy quiet for every WhatsApp message OpenWA now carries — so an applicant
 * gets one WhatsApp message per event, never two. The integration fan-out is
 * stubbed here (its own suite covers it); the meeting rules run for real.
 */
jest.mock('@observability/log', () => ({ logs: { server: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() } } }));
jest.mock('../../integration/onboardingEvents', () => ({ emitMeetingEvent: jest.fn().mockResolvedValue(undefined), emitEmailVerification: jest.fn() }));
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
import { notifyEvent } from '@services/notify/notify.service';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { MeetingModel } from '../../meeting.model';
import { runMeetingReminders } from '../../meeting.reminder';
import { meetingService } from '../../meeting.service';
import { saveChannelSettings } from '../../integration/onboardingChannels';
import { emitMeetingEvent } from '../../integration/onboardingEvents';
import type { OnboardingEvent } from '../../integration/onboardingIntegration.constants';
import { OnboardingChannelSettingsModel, OnboardingSlotLockModel } from '../../integration/onboardingIntegration.model';

const emit = emitMeetingEvent as jest.Mock;
const notify = notifyEvent as jest.Mock;

jest.setTimeout(60_000);

let phone = 9400000000;
const nextPhone = () => String(++phone);

async function applicant() {
  const id = new Types.ObjectId();
  await UserModel.collection.insertOne({ _id: id, auth: { email: `${id.toString()}@example.com` }, profile: { first_name: 'Asha' } } as never);
  return id.toString();
}

/** A raised HOST meeting for a fresh account. */
async function raised(at = '2031-02-03T05:00:00.000Z') {
  const user = await applicant();
  const meeting = await meetingService.request(user, 'HOST', { requested_at: at, contact_phone: nextPhone() });
  return { user, id: String(meeting?.id) };
}

const emitted = () => emit.mock.calls.map(([event]) => event as OnboardingEvent);
const openWaOn = (...events: OnboardingEvent[]) => saveChannelSettings({ openwa_account: 'acc1', events: events.map((event) => ({ event, openwa: true })) }, null);
const skipOf = (waEvent: string) => notify.mock.calls.find(([opts]) => opts.event === waEvent)?.[0].skip;

beforeAll(async () => {
  await OnboardingSlotLockModel.createIndexes();
});

beforeEach(() => {
  jest.clearAllMocks();
});

describe('what the meeting service emits', () => {
  it('announces a new request as an application, then a booking', async () => {
    await raised();
    expect(emitted()).toEqual(['onboarding.application.created', 'onboarding.meeting.booked']);
    expect(emit.mock.calls[0][1]).toMatchObject({ kind: 'HOST', status: 'REQUESTED' });
  });

  it('announces a move with its reason, and a cancellation with its reason', async () => {
    const { user } = await raised();
    emit.mockClear();
    await meetingService.rescheduleMyMeeting(user, 'HOST', '2031-02-03T07:00:00.000Z', 'A delivery lands that morning');
    expect(emit).toHaveBeenCalledWith('onboarding.meeting.rescheduled', expect.objectContaining({ reschedule_count: 1 }), { reason: 'A delivery lands that morning' });
    await meetingService.cancelMyMeeting(user, 'HOST', 'Travelling for the whole month');
    expect(emit).toHaveBeenLastCalledWith('onboarding.meeting.cancelled', expect.objectContaining({ status: 'CANCELLED' }), { reason: 'Travelling for the whole month' });
  });

  it('announces staff scheduling, a real move, and completion once — never a link edit', async () => {
    const { id } = await raised();
    emit.mockClear();
    await meetingService.update(id, { status: 'SCHEDULED', scheduled_at: '2031-02-03T05:00:00.000Z', meeting_link: 'https://meet.example/a' });
    await meetingService.update(id, { meeting_link: 'https://meet.example/b' });
    await meetingService.update(id, { scheduled_at: '2031-02-03T08:00:00.000Z' });
    await meetingService.update(id, { status: 'DONE' });
    await meetingService.update(id, { notes: 'went well' });
    expect(emitted()).toEqual(['onboarding.meeting.scheduled', 'onboarding.meeting.rescheduled', 'onboarding.meeting.completed']);
  });

  it('announces a decision: approval with no reason, denial with the interviewer’s feedback', async () => {
    const first = await raised('2031-02-04T05:00:00.000Z');
    await meetingService.update(first.id, { status: 'DONE' });
    emit.mockClear();
    await meetingService.decide(first.id, 'DENIED', 'Not enough hosting experience yet');
    expect(emit).toHaveBeenCalledWith('onboarding.application.rejected', expect.anything(), { reason: 'Not enough hosting experience yet' });

    const second = await raised('2031-02-05T05:00:00.000Z');
    await meetingService.update(second.id, { status: 'DONE' });
    emit.mockClear();
    await meetingService.decide(second.id, 'APPROVED', 'Strong fit');
    expect(emit).toHaveBeenCalledWith('onboarding.application.approved', expect.anything(), { reason: null });
  });

  it('announces a staff reject as a cancellation and a rejection', async () => {
    const { id } = await raised();
    emit.mockClear();
    await meetingService.cancelByStaff(id, 'Survey not satisfying');
    expect(emitted()).toEqual(['onboarding.meeting.cancelled', 'onboarding.application.rejected']);
    expect(emit.mock.calls[1][2]).toEqual({ reason: 'Survey not satisfying' });
  });

  it('keeps the action when the integration layer fails, logging why', async () => {
    emit.mockRejectedValueOnce(new Error('integration down'));
    await expect(raised()).resolves.toMatchObject({ id: expect.any(String) });
    expect(logs.server.error).toHaveBeenCalledWith('meeting', 'emitEvent', expect.objectContaining({ event: 'onboarding.application.created' }));
  });
});

describe('one WhatsApp message per event', () => {
  it('sends the booking on AiSensy until OpenWA carries it, then only on OpenWA', async () => {
    await raised('2031-03-01T05:00:00.000Z');
    expect(skipOf('HOST_ONBOARDING_BOOKED')).toEqual({ whatsapp: false });
    notify.mockClear();
    await openWaOn('onboarding.meeting.booked');
    await raised('2031-03-01T06:00:00.000Z');
    expect(skipOf('HOST_ONBOARDING_BOOKED')).toEqual({ whatsapp: true });
  });

  it('reads the move from its own switch, not the booking’s', async () => {
    await openWaOn('onboarding.meeting.booked');
    const { user } = await raised();
    notify.mockClear();
    await meetingService.rescheduleMyMeeting(user, 'HOST', '2031-02-03T07:00:00.000Z', 'A clash with a class');
    expect(skipOf('HOST_ONBOARDING_BOOKED')).toEqual({ whatsapp: false });
    await openWaOn('onboarding.meeting.rescheduled');
    notify.mockClear();
    await meetingService.rescheduleMyMeeting(user, 'HOST', '2031-02-03T09:00:00.000Z', 'Another clash, sorry');
    expect(skipOf('HOST_ONBOARDING_BOOKED')).toEqual({ whatsapp: true });
  });

  it('keeps the interview confirmation and the rejections on AiSensy unless OpenWA carries them', async () => {
    const { id } = await raised();
    await meetingService.update(id, { status: 'SCHEDULED', scheduled_at: '2031-02-03T05:00:00.000Z' });
    expect(skipOf('HOST_ONBOARDING_INTERVIEW')).toEqual({ whatsapp: false });

    await openWaOn('onboarding.meeting.scheduled', 'onboarding.application.rejected');
    const other = await raised('2031-02-06T05:00:00.000Z');
    notify.mockClear();
    await meetingService.update(other.id, { status: 'SCHEDULED', scheduled_at: '2031-02-06T05:00:00.000Z' });
    expect(skipOf('HOST_ONBOARDING_INTERVIEW')).toEqual({ whatsapp: true });
    await meetingService.cancelByStaff(other.id, 'Survey incomplete');
    expect(skipOf('HOST_ONBOARDING_REJECTED')).toEqual({ whatsapp: true });

    const denied = await raised('2031-02-07T05:00:00.000Z');
    await meetingService.update(denied.id, { status: 'DONE' });
    notify.mockClear();
    await meetingService.decide(denied.id, 'DENIED', 'Not the right fit now');
    expect(skipOf('HOST_ONBOARDING_REJECTED')).toEqual({ whatsapp: true });
  });

  it('keeps AiSensy on when the channel map cannot be read', async () => {
    jest.spyOn(OnboardingChannelSettingsModel, 'findOne').mockImplementation(() => {
      throw new Error('settings unreadable');
    });
    await raised();
    expect(skipOf('HOST_ONBOARDING_BOOKED')).toEqual({ whatsapp: false });
    expect(logs.server.warn).toHaveBeenCalledWith('meeting', 'aisensyOff', expect.objectContaining({ event: 'onboarding.meeting.booked' }));
    jest.restoreAllMocks();
  });

  it('sends the reminder on AiSensy, or leaves it to OpenWA, and always emits it', async () => {
    const at = new Date(Date.now() + 2 * 60 * 60_000 - 5 * 60_000);
    const user = await applicant();
    await MeetingModel.create({ kind: 'HOST', user_id: new Types.ObjectId(user), requested_at: at, scheduled_at: at, status: 'SCHEDULED' });
    await runMeetingReminders(Date.now());
    expect(whatsappService.send).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith('onboarding.meeting.reminder', expect.objectContaining({ status: 'SCHEDULED' }));

    jest.clearAllMocks();
    await openWaOn('onboarding.meeting.reminder');
    const later = new Date(at.getTime() + 60_000);
    await MeetingModel.create({ kind: 'HOST', user_id: new Types.ObjectId(user), requested_at: later, scheduled_at: later, status: 'SCHEDULED' });
    await runMeetingReminders(Date.now());
    expect(whatsappService.send).not.toHaveBeenCalled();
    expect(emit).toHaveBeenCalledWith('onboarding.meeting.reminder', expect.anything());
  });
});
