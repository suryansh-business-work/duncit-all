/**
 * The phone notification for a booking request, against the database: one per
 * round, a reminder each interval while the venue has not answered (never two
 * for the same interval), and taken down once it is answered or runs out.
 */
import { Types } from 'mongoose';
import {
  awaitsVenue,
  closeVenueRequestPush,
  resumeVenueRequestReminders,
  runVenueRequestPushSweep,
  startVenueRequestPush,
  startVenueRequestPushScheduler,
  venueRequestTag,
} from '../../venueRequestPush';
import { VenueRequestPushModel } from '../../venueRequestPush.model';
import { VenueSlotModel } from '../../../venueSlot/venueSlot.model';
import { UserModel } from '@modules/access/user/user.model';
import * as pushGateway from '@modules/engagement/notification/notification.push';
import * as liveActivity from '@modules/engagement/notification/push.liveActivity';
import { AppSettingsModel } from '@modules/platform/settings/settings.model';
import * as clusterJob from '@utils/clusterJob';
import { logs } from '@observability/log';

const HOUR = 3_600_000;

let phones: jest.SpyInstance;
let browsers: jest.SpyInstance;
let cancel: jest.SpyInstance;
let logError: jest.SpyInstance;

beforeEach(() => {
  jest.spyOn(pushGateway, 'ensureVapid').mockResolvedValue(undefined);
  // Both answer with their outcomes: the sender spreads them, so anything else throws after the send.
  phones = jest.spyOn(pushGateway, 'pushToPhones').mockResolvedValue([]);
  browsers = jest.spyOn(pushGateway, 'pushToBrowsers').mockResolvedValue([]);
  cancel = jest.spyOn(pushGateway, 'pushCountdownCancel').mockResolvedValue(undefined);
  logError = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

const offer = (over: Record<string, unknown> = {}) => ({
  model: 'PER_GUEST',
  rate: 500,
  pax: 20,
  pets: false,
  quote: { model: 'PER_PAX', rate: 500, pax: 20, date: '2027-01-01', base: 3000, venue_price: 3000, venue_payout: 3000, total: 3300, confirmed_at: new Date() },
  status: 'SENT',
  round: 1,
  history: [],
  min_guests: 6,
  expires_at: new Date(Date.now() + 12 * HOUR),
  ...over,
});

/** A pending request on a slot two days out, waiting on the venue. */
const request = (over: Record<string, unknown> = {}) =>
  VenueSlotModel.create({
    venue_id: new Types.ObjectId(),
    owner_user_id: new Types.ObjectId(),
    start_at: new Date(Date.now() + 48 * HOUR),
    end_at: new Date(Date.now() + 50 * HOUR),
    status: 'PENDING',
    booked_by_pod_id: new Types.ObjectId(),
    offer: offer(),
    ...over,
  });

const about = { podTitle: 'Rooftop Jam', linkUrl: '/venue-chat/p1' };
const sent = () => phones.mock.calls.map(([message]) => message);
const rowOf = (slotId: unknown) => VenueRequestPushModel.findOne({ slot_id: slotId }).lean();
const after = async (slotId: unknown, ms: number) => new Date((await rowOf(slotId))!.started_at.getTime() + ms);

describe('awaitsVenue', () => {
  it("is a pending hold whose next move is the venue's", () => {
    const pod = new Types.ObjectId();
    expect(awaitsVenue({ status: 'PENDING', booked_by_pod_id: pod })).toBe(true);
    expect(awaitsVenue({ status: 'PENDING', booked_by_pod_id: pod, offer: { status: 'SENT' } as never })).toBe(true);
    expect(awaitsVenue({ status: 'PENDING', booked_by_pod_id: pod, offer: { status: 'COUNTERED' } as never })).toBe(false);
    expect(awaitsVenue({ status: 'BOOKED', booked_by_pod_id: pod })).toBe(false);
    expect(awaitsVenue({ status: 'PENDING', booked_by_pod_id: null })).toBe(false);
  });
});

describe('a request reaching the venue', () => {
  it("pushes the deadline in words and as the countdown's own values, once per round", async () => {
    const owner = await UserModel.create({ auth: { email: 'venue@x.com' }, profile: { first_name: 'Olu' } });
    const slot = await request({ owner_user_id: owner._id });

    await startVenueRequestPush(slot, about);
    await startVenueRequestPush(slot, about);

    const deadline = slot.offer!.expires_at!.getTime();
    expect(sent()).toEqual([
      expect.objectContaining({
        tag: venueRequestTag(slot._id),
        title: 'New booking request: Rooftop Jam',
        link_url: '/venue-chat/p1',
        urgent: true,
        data: { countdown_until: deadline, countdown_urgent_at: deadline - HOUR },
      }),
    ]);
    expect(sent()[0].body).toMatch(/^Accept or decline by .+ \(12 h left\), or it is cancelled automatically\.$/);
    expect(phones).toHaveBeenCalledWith(sent()[0], [String(owner._id)]);
    expect(browsers).toHaveBeenCalledWith(sent()[0], [String(owner._id)]);
    expect(logError).not.toHaveBeenCalled();
  });

  it("says the host countered on a later round, and uses the slot's start for a request made before offers", async () => {
    const countered = await request({ offer: offer({ round: 3 }) });
    await startVenueRequestPush(countered, about);
    const legacy = await request({ offer: null });
    await startVenueRequestPush(legacy, { podTitle: 'Old Jam' });

    expect(sent()[0].title).toBe('Host countered: Rooftop Jam');
    expect(sent()[1]).toMatchObject({ title: 'New booking request: Old Jam', link_url: null });
    expect(sent()[1].data.countdown_until).toBe(legacy.start_at.getTime());
    expect((await rowOf(legacy._id))?.round).toBe(0);
  });

  it('pushes again when a new pod asks for the same window', async () => {
    const slot = await request();
    await startVenueRequestPush(slot, about);
    slot.booked_by_pod_id = new Types.ObjectId();
    await VenueRequestPushModel.deleteMany({ pod_id: slot.booked_by_pod_id });
    await startVenueRequestPush(slot, about);

    expect(sent()).toHaveLength(2);
  });

  it('says nothing about a request that is not waiting on the venue', async () => {
    const slot = await request({ offer: offer({ status: 'COUNTERED' }) });
    await startVenueRequestPush(slot, about);

    expect(phones).not.toHaveBeenCalled();
    expect(await rowOf(slot._id)).toBeNull();
  });

  it('logs a push or a write that failed instead of failing the move', async () => {
    const slot = await request();
    phones.mockRejectedValueOnce(new Error('expo down'));
    await expect(startVenueRequestPush(slot, about)).resolves.toBeUndefined();
    jest.spyOn(VenueRequestPushModel, 'updateOne').mockRejectedValueOnce(new Error('db down') as never);
    await expect(startVenueRequestPush(await request(), about)).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledTimes(2);
    expect(logError).toHaveBeenCalledWith('venueRequestPush', 'start', expect.objectContaining({ slot_id: String(slot._id) }));
  });
});

describe('the reminders', () => {
  it('sends one each interval, and one only when intervals were missed', async () => {
    const slot = await request();
    await startVenueRequestPush(slot, about);
    phones.mockClear();

    expect(await runVenueRequestPushSweep(await after(slot._id, HOUR - 1000))).toEqual({ reminded: 0, closed: 0 });
    expect(await runVenueRequestPushSweep(await after(slot._id, HOUR))).toEqual({ reminded: 1, closed: 0 });
    expect(await runVenueRequestPushSweep(await after(slot._id, HOUR + 60_000))).toEqual({ reminded: 0, closed: 0 });
    expect(await runVenueRequestPushSweep(await after(slot._id, 4 * HOUR))).toEqual({ reminded: 1, closed: 0 });

    expect(sent().map((message) => message.title)).toEqual([
      'Still waiting for your answer: Rooftop Jam',
      'Still waiting for your answer: Rooftop Jam',
    ]);
    expect(sent()[1].body).toContain('(8 h left)');
    expect(sent()[1].tag).toBe(venueRequestTag(slot._id));
    expect((await rowOf(slot._id))?.reminders).toBe(4);
    expect(logError).not.toHaveBeenCalled();
  });

  it('is sent by one server only when two sweep the same interval', async () => {
    const slot = await request();
    await startVenueRequestPush(slot, about);
    phones.mockClear();
    const now = await after(slot._id, HOUR);

    const [first, second] = await Promise.all([runVenueRequestPushSweep(now), runVenueRequestPushSweep(now)]);

    expect(first.reminded + second.reminded).toBe(1);
    expect(phones).toHaveBeenCalledTimes(1);
    expect(logError).not.toHaveBeenCalled();
  });

  it('sends none when the interval is set to 0, and still takes an answered request down', async () => {
    await AppSettingsModel.create({ singleton_key: 'app', venue_request_reminder_minutes: 0 });
    const slot = await request();
    await startVenueRequestPush(slot, about);
    phones.mockClear();

    expect(await runVenueRequestPushSweep(await after(slot._id, 5 * HOUR))).toEqual({ reminded: 0, closed: 0 });
    await VenueSlotModel.updateOne({ _id: slot._id }, { $set: { status: 'BOOKED' } });
    expect(await runVenueRequestPushSweep()).toEqual({ reminded: 0, closed: 1 });
    expect(phones).not.toHaveBeenCalled();
  });

  it.each([
    ['accepted', { status: 'BOOKED' }],
    ['countered', { 'offer.status': 'COUNTERED' }],
    ['past its answer time', { 'offer.expires_at': new Date(Date.now() - 1000) }],
    ['taken by another pod', { booked_by_pod_id: new Types.ObjectId() }],
  ])('stops once the request is %s', async (_what, change) => {
    const slot = await request();
    await startVenueRequestPush(slot, about);
    phones.mockClear();
    await VenueSlotModel.updateOne({ _id: slot._id }, { $set: change });

    expect(await runVenueRequestPushSweep(await after(slot._id, 2 * HOUR))).toEqual({ reminded: 0, closed: 1 });

    expect(phones).not.toHaveBeenCalled();
    expect(cancel).toHaveBeenCalledWith(venueRequestTag(slot._id), [String(slot.owner_user_id)]);
    expect(await rowOf(slot._id)).toBeNull();
  });

  it('takes the notification down once when the hold is gone and two servers see it', async () => {
    const slot = await request();
    await startVenueRequestPush(slot, about);
    await VenueSlotModel.deleteOne({ _id: slot._id });

    const [first, second] = await Promise.all([runVenueRequestPushSweep(), runVenueRequestPushSweep()]);

    expect(first.closed + second.closed).toBe(1);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('logs one request that failed and carries on with the rest', async () => {
    const first = await request();
    const second = await request();
    await startVenueRequestPush(first, about);
    await startVenueRequestPush(second, about);
    phones.mockClear();
    phones.mockRejectedValueOnce(new Error('expo down'));

    expect(await runVenueRequestPushSweep(await after(second._id, HOUR + 60_000))).toEqual({ reminded: 1, closed: 0 });
    expect(logError).toHaveBeenCalledTimes(1);
    expect(logError).toHaveBeenCalledWith('venueRequestPush', 'sweep', expect.objectContaining({ slot_id: expect.any(String) }));
  });

  it('runs every minute as a cluster job', async () => {
    const stop = jest.fn();
    const start = jest.spyOn(clusterJob, 'startClusterJob').mockReturnValue(stop);

    expect(startVenueRequestPushScheduler()).toBe(stop);

    const [job] = start.mock.calls[0];
    expect(job).toMatchObject({ component: 'venue-request-push', operation: 'sweep', intervalMs: 60_000 });
    await expect(job.run()).resolves.toEqual({ reminded: 0, closed: 0 });
  });
});

describe('answering, and the venue taking its counter back', () => {
  it('takes the notification down at once, and only when one was sent', async () => {
    const slot = await request();
    await startVenueRequestPush(slot, about);

    await closeVenueRequestPush(slot._id);
    await closeVenueRequestPush(slot._id);

    expect(cancel).toHaveBeenCalledTimes(1);
    expect(await rowOf(slot._id)).toBeNull();
  });

  it('logs a takedown that failed', async () => {
    const slot = await request();
    await startVenueRequestPush(slot, about);
    cancel.mockRejectedValueOnce(new Error('expo down'));

    await expect(closeVenueRequestPush(slot._id)).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledWith('venueRequestPush', 'close', expect.objectContaining({ slot_id: String(slot._id) }));
  });

  it('starts the reminders again without sending anything now', async () => {
    const slot = await request({ offer: offer({ round: 3 }) });
    await resumeVenueRequestReminders(slot, about);
    const countered = await request({ offer: offer({ status: 'COUNTERED' }) });
    await resumeVenueRequestReminders(countered, about);
    const legacy = await request({ offer: null });
    await resumeVenueRequestReminders(legacy, about);

    expect(phones).not.toHaveBeenCalled();
    expect((await rowOf(slot._id))?.round).toBe(3);
    expect(await rowOf(countered._id)).toBeNull();
    expect((await rowOf(legacy._id))?.round).toBe(0);
  });

  it('logs a resume that failed', async () => {
    jest.spyOn(VenueRequestPushModel, 'updateOne').mockRejectedValueOnce(new Error('db down') as never);
    const slot = await request();

    await expect(resumeVenueRequestReminders(slot, about)).resolves.toBeUndefined();

    expect(logError).toHaveBeenCalledWith('venueRequestPush', 'resume', expect.objectContaining({ slot_id: String(slot._id) }));
  });
});

describe('the minute tick', () => {
  it('takes down iPhone countdown cards that have run out, even with no open request', async () => {
    const ended = jest.spyOn(liveActivity, 'endExpiredLiveActivities').mockResolvedValue(undefined);
    const now = new Date();

    await runVenueRequestPushSweep(now);

    expect(ended).toHaveBeenCalledWith(now);
  });
});
