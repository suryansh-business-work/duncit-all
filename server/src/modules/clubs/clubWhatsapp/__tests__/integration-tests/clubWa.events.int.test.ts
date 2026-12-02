/**
 * What gets queued for a club's WhatsApp group, and what the attendee list of
 * an announcement holds: only confirmed bookings, named the way each member
 * chose, never twice for one happening.
 */
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { PodModel } from '@modules/pods/pod/pod.model';
import { loadCancelledPod, loadPodAnnouncement } from '../../clubWa.data';
import { recordClubWaEvent } from '../../clubWa.events';
import { tellClubGroupsOfReminders } from '@modules/platform/whatsapp/whatsapp.scheduler';
import { ClubWaEventModel, ClubWaSettingsModel } from '../../clubWa.model';
import { automatedClub, booking, club, pod, user, venue } from '../support/clubWaFixtures';

afterEach(() => jest.restoreAllMocks());

describe('recordClubWaEvent', () => {
  it('queues a happening once, however many times it is told', async () => {
    const { clubId } = await automatedClub();
    const podId = await pod(clubId);
    const asha = await user('Asha');
    const tell = () => recordClubWaEvent({ trigger: 'PAID_BOOKING_CONFIRMED', key: 'payment:p1', pod_id: podId, user_id: asha });
    const answers = await Promise.all([tell(), tell(), tell()]);
    expect(answers).toEqual([true, true, true]);
    expect(await ClubWaEventModel.find().lean()).toMatchObject([{ event_key: 'PAID_BOOKING_CONFIRMED:payment:p1', club_id: clubId, pod_id: podId, user_id: asha, status: 'PENDING' }]);
  });

  it('finds the club from the pod, even a cancelled one', async () => {
    const { clubId } = await automatedClub();
    const podId = await pod(clubId, { deleted_at: new Date() });
    await expect(recordClubWaEvent({ trigger: 'POD_CANCELLED', key: `pod:${String(podId)}`, pod_id: podId })).resolves.toBe(true);
    expect(await ClubWaEventModel.findOne().lean()).toMatchObject({ club_id: clubId });
  });

  it.each([
    ['a club that never set WhatsApp up', async () => ({ clubId: await club() })],
    ['a club with automation off', () => automatedClub({ enabled: false })],
    ['a club whose only group is switched off', () => automatedClub({}, { enabled: false })],
  ])('keeps nothing for %s', async (_what, make) => {
    const { clubId } = await make();
    await expect(recordClubWaEvent({ trigger: 'MEMBER_JOINED', key: 'f1', club_id: clubId })).resolves.toBe(false);
    expect(await ClubWaEventModel.countDocuments()).toBe(0);
  });

  it('keeps nothing for a trigger the club left off, nor for a pod without a club', async () => {
    const { clubId } = await automatedClub();
    await expect(recordClubWaEvent({ trigger: 'POD_SOLD_OUT', key: 'x', club_id: clubId })).resolves.toBe(false);
    await expect(recordClubWaEvent({ trigger: 'POD_SOLD_OUT', key: 'x', pod_id: new Types.ObjectId() })).resolves.toBe(false);
    await expect(recordClubWaEvent({ trigger: 'POD_SOLD_OUT', key: 'x', pod_id: 'not-an-id' })).resolves.toBe(false);
    expect(await ClubWaEventModel.countDocuments()).toBe(0);
  });

  it('never throws, so a booking can never fail because of it', async () => {
    const warn = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    jest.spyOn(ClubWaSettingsModel, 'findOne').mockImplementation(() => {
      throw new Error('database down');
    });
    await expect(recordClubWaEvent({ trigger: 'MEMBER_JOINED', key: 'f1', club_id: new Types.ObjectId() })).resolves.toBe(false);
    expect(warn).toHaveBeenCalledWith('club-whatsapp', 'record', expect.objectContaining({ trigger: 'MEMBER_JOINED' }));
  });
});

describe('loadPodAnnouncement', () => {
  it('lists confirmed bookings in joining order, as each member chose, without the hosts', async () => {
    const clubId = await club({ club_id: 'sketchers' });
    const meera = await user('Meera', 'Rao');
    const podId = await pod(clubId, { pod_hosts_id: [meera], venue_id: await venue(), pod_type: 'PAID', pod_amount: 299 });
    const [asha, ravi, kiran, gone, refunded] = await Promise.all([user('Asha', 'Verma'), user('Ravi', 'Singh', 'FULL_NAME'), user('Kiran', 'Das', 'ANONYMOUS'), user('Gone'), user('Refunded')]);
    await booking(podId, meera, {}, new Date('2026-12-01T09:00:00Z'));
    await booking(podId, ravi, { seats: 2 }, new Date('2026-12-01T11:00:00Z'));
    await booking(podId, asha, {}, new Date('2026-12-01T10:00:00Z'));
    await booking(podId, kiran, {}, new Date('2026-12-01T12:00:00Z'));
    await booking(podId, gone, { status: 'BACKED_OUT' });
    await booking(podId, refunded, { refund_status: 'PROCESSED' });
    await PodModel.collection.updateOne({ _id: podId }, { $set: { extra_seats: 1 } });

    const loaded = await loadPodAnnouncement(podId);
    expect(loaded?.banner_url).toBe('https://ik.imagekit.io/duncit/banner.jpg');
    expect(loaded?.data).toMatchObject({
      club_name: 'Lucknow Sketchers',
      price_or_free: '₹299',
      venue_name: 'Cafe Arabica',
      total_spots: 10,
      confirmed_spots: 6,
      remaining_spots: 4,
      hosts: [{ first_name: 'Meera', display: 'FIRST_NAME' }],
      attendees: [
        { first_name: 'Asha', display: 'FIRST_NAME', seats: 1 },
        { first_name: 'Ravi', display: 'FULL_NAME', seats: 2 },
        { first_name: 'Kiran', display: 'ANONYMOUS', seats: 1 },
      ],
    });
    expect(loaded?.data.pod_url).toMatch(/\/club\/sketchers\/pod\/pod-[a-f0-9]{6}$/);
    expect(loaded?.data.google_maps_url).toContain('Cafe%20Arabica');
  });

  it('says FREE, counts an open pod, and heads it with a picture rather than a video', async () => {
    const podId = await pod(await club(), { no_of_spots: 0, pod_images_and_videos: [{ url: 'https://x/v.mp4', type: 'VIDEO' }, { url: 'https://x/p.jpg', type: 'IMAGE' }] });
    await booking(podId, await user('Asha'));
    const loaded = await loadPodAnnouncement(podId);
    expect(loaded).toMatchObject({ banner_url: 'https://x/p.jpg', data: { price_or_free: 'FREE', confirmed_spots: 1, total_spots: 0, venue_name: '', google_maps_url: '' } });
  });

  it.each([
    ['a cancelled pod', { deleted_at: new Date() }],
    ['a hidden pod', { is_hidden: true }],
    ['a pod without a club', { club_id: null }],
  ])('has nothing to announce for %s', async (_what, over) => {
    await expect(loadPodAnnouncement(await pod(await club(), over))).resolves.toBeNull();
  });

  it('has nothing for a pod whose club is gone or a pod that is gone', async () => {
    await expect(loadPodAnnouncement(await pod(new Types.ObjectId()))).resolves.toBeNull();
    await expect(loadPodAnnouncement(new Types.ObjectId())).resolves.toBeNull();
  });
});

describe('loadCancelledPod', () => {
  it('reads a cancelled pod, which the normal reads hide', async () => {
    const podId = await pod(await club(), { deleted_at: new Date() });
    await expect(loadCancelledPod(podId)).resolves.toMatchObject({ club_name: 'Lucknow Sketchers', pod_name: 'Sunday Sketch Walk' });
  });

  it('has nothing for a pod without a club or whose club is gone', async () => {
    await expect(loadCancelledPod(await pod(await club(), { club_id: null }))).resolves.toBeNull();
    await expect(loadCancelledPod(await pod(new Types.ObjectId()))).resolves.toBeNull();
  });
});

describe('tellClubGroupsOfReminders', () => {
  it('reminds a club group once per pod and start time, and only about pods someone joined', async () => {
    const { clubId } = await automatedClub();
    await ClubWaSettingsModel.updateOne({ club_id: clubId }, { $set: { 'triggers.POD_REMINDER': true } });
    const host = new Types.ObjectId();
    const start = new Date('2026-12-07T04:30:00.000Z');
    const joined = { _id: new Types.ObjectId(), club_id: clubId, pod_date_time: start, pod_hosts_id: [host], pod_attendees: [host, new Types.ObjectId()] };
    const hostsOnly = { _id: new Types.ObjectId(), club_id: clubId, pod_date_time: start, pod_hosts_id: [host], pod_attendees: [host] };
    const noClub = { ...joined, _id: new Types.ObjectId(), club_id: null };
    await tellClubGroupsOfReminders([joined, hostsOnly, noClub]);
    await tellClubGroupsOfReminders([joined]);
    expect(await ClubWaEventModel.find().select('event_key trigger').lean()).toMatchObject([{ trigger: 'POD_REMINDER', event_key: `POD_REMINDER:${String(joined._id)}:${start.getTime()}` }]);
    await tellClubGroupsOfReminders([hostsOnly]);
    expect(await ClubWaEventModel.countDocuments()).toBe(1);
  });
});
