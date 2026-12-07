/**
 * raiseSos / requestCallback → Support Slack alerts. What matters: once the SOS
 * or callback is saved and stamped with its ticket number, Support's channel is
 * told with the same published record the console receives; a refused request
 * (no phone on the profile) announces nothing.
 */
const announceSos = jest.fn();
const announceCallback = jest.fn();
const sosCreate = jest.fn();
const callbackCreate = jest.fn();
const findUser = jest.fn();

jest.mock('../../bouncer.slack', () => ({
  announceSos: (p: unknown) => announceSos(p),
  announceCallback: (p: unknown) => announceCallback(p),
}));
jest.mock('../../bouncer.model', () => ({
  BouncerSosAlertModel: { create: (a: unknown) => sosCreate(a) },
  BouncerCallbackRequestModel: { create: (a: unknown) => callbackCreate(a) },
  BouncerFeedbackModel: {},
  PodFeedbackReminderModel: {},
}));
jest.mock('../../bouncer.feedback', () => ({
  aspectsForPod: async () => [],
  deriveCategory: jest.fn(),
  normalizeRatings: jest.fn(),
  summarizeForPod: jest.fn(),
}));
/** A mongoose query stand-in: awaitable directly or after `.select()`. */
const query = (value: unknown) => Object.assign(Promise.resolve(value), { select: () => Promise.resolve(value) });
jest.mock('@modules/access/user/user.model', () => ({ UserModel: { findById: () => query(findUser()) } }));
jest.mock('@modules/pods/pod/pod.model', () => ({
  PodModel: {
    findById: () =>
      query({ _id: '65aa000000000000000000a1', pod_title: 'Sunset Trek', pod_hosts_id: [], venue_id: null, club_id: null, pod_date_time: null }),
  },
}));
jest.mock('@modules/engagement/notification/notification.service', () => ({ notificationService: { create: jest.fn() } }));
jest.mock('@modules/moderation/moderation.ai', () => ({ aiValidateCallbackReason: async () => true }));
jest.mock('@realtime/io', () => ({
  getIo: () => {
    throw new Error('socket server not started');
  },
}));

import { Types } from 'mongoose';
import { bouncerService } from '../../bouncer.service';

const USER = '65aa00000000000000000001';
const POD = '65aa000000000000000000a1';
const savedDoc = (fields: Record<string, unknown>) => ({
  _id: new Types.ObjectId('65aa0000000000000000abcd'),
  ticket_no: '',
  created_at: new Date('2026-12-07T10:00:00.000Z'),
  save: jest.fn().mockResolvedValue(undefined),
  ...fields,
});

beforeEach(() => {
  jest.clearAllMocks();
  findUser.mockReturnValue({ _id: USER, profile: { first_name: 'Asha', last_name: 'K' }, auth: { phone: { number: '9000000001', extension: '91' } } });
  sosCreate.mockImplementation(async (f: Record<string, unknown>) => savedDoc(f));
  callbackCreate.mockImplementation(async (f: Record<string, unknown>) => savedDoc(f));
});

describe('bouncerService Slack alerts', () => {
  it('announces a raised SOS with its stamped ticket number', async () => {
    const pub = await bouncerService.raiseSos(USER, { pod_id: POD, message: ' Help ', location: { lat: 1, lng: 2 } });
    expect(announceSos).toHaveBeenCalledWith(pub);
    expect(pub).toEqual(
      expect.objectContaining({ ticket_no: 'SOS-00ABCD', message: 'Help', contact_phone: '+919000000001', location: { lat: 1, lng: 2 } })
    );
    expect(pub.pod).toEqual(expect.objectContaining({ title: 'Sunset Trek' }));
  });

  it('announces a callback request with its stamped ticket number', async () => {
    const pub = await bouncerService.requestCallback(USER, { pod_id: POD, reason: 'Refund question' });
    expect(announceCallback).toHaveBeenCalledWith(pub);
    expect(pub).toEqual(expect.objectContaining({ ticket_no: 'CB-00ABCD', reason: 'Refund question', contact_phone: '+919000000001' }));
  });

  it('announces nothing when a callback is refused for a missing phone', async () => {
    findUser.mockReturnValue({ _id: USER, profile: {}, auth: {} });
    await expect(bouncerService.requestCallback(USER, {})).rejects.toThrow('No phone number');
    expect(callbackCreate).not.toHaveBeenCalled();
    expect(announceCallback).not.toHaveBeenCalled();
  });
});
