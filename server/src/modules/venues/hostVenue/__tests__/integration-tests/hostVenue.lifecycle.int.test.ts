/** Rejected, fixed and sent again; offered back as a saved venue; closed when its date passes. */
import { Types } from 'mongoose';
import { PodModel } from '@modules/pods/pod/pod.model';
import { podService } from '@modules/pods/pod/pod.service';
import { dropHostVenueAfterEdit, hostVenueForCreate, hostVenueForResubmit } from '@modules/pods/pod/pod.hostVenue';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { hostVenueRequestUpdates } from '@modules/venues/venueOffer/venueOffer.hostUpdates';
import * as emailService from '@services/email/email.service';
import * as checks from '../../hostVenue.checks';
import { runHostVenueExpirySweep } from '../../hostVenue.expiry';
import { decideHostVenueReview } from '../../hostVenue.review.service';
import { myHostVenues } from '../../hostVenue.saved';
import { DAY_MS, seedHost, seedPod } from './hostVenue.fixture';

const RATE = { own_venue_commission_pct: 18 };
let notify: jest.SpyInstance;

beforeEach(() => {
  notify = jest.spyOn(notificationService, 'create').mockResolvedValue({} as never);
  jest.spyOn(emailService, 'sendEmail').mockResolvedValue({ skipped: false } as never);
  // The checks have their own spec; here they would only outlive the test.
  jest.spyOn(checks, 'queueHostVenueChecks').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

const typed = { name: 'Terrace Room', address: '14 Vipul Khand', landmark: 'Gate 2', image_urls: ['https://cdn.test/b.jpg'] };

describe('the appeal round', () => {
  it('sends a fixed venue back to the queue and keeps what was already asked', async () => {
    const hostId = await seedHost(RATE);
    const id = await seedPod(hostId);
    await decideHostVenueReview(id, { approve: false, reasons: ['NOT_ENOUGH_DETAILS'] }, hostId);

    const [update] = await hostVenueRequestUpdates(hostId);
    expect(update).toMatchObject({ own_venue: true, kind: 'REJECTED', venue_id: '', venue_name: 'Terrace Room', pod_id: id });

    await podService.hostResubmit(id, hostId, { host_venue: typed });
    const pod = await PodModel.findById(id).lean();
    expect(pod).toMatchObject({ venue_approval_status: 'PENDING', is_active: false, venue_decline_reason: null });
    expect(pod?.host_venue).toMatchObject({ landmark: 'Gate 2', review: expect.objectContaining({ status: 'PENDING' }) });
    expect(pod?.host_venue?.rounds).toHaveLength(1);
    await expect(hostVenueRequestUpdates(hostId)).resolves.toEqual([]);

    const again = await decideHostVenueReview(id, { approve: true }, hostId);
    expect(again.rounds.map((round) => round.status)).toEqual(['REJECTED', 'APPROVED']);
  });

  it('shows one pod’s rejection on its page whatever its age', async () => {
    const hostId = await seedHost();
    const old = new Date(Date.now() - 30 * DAY_MS);
    const id = await seedPod(
      hostId,
      { venue_approval_status: 'DECLINED', venue_decline_reason: 'No photos' },
      { review: { status: 'REJECTED', submitted_at: old, decided_at: old, reason: 'No photos' } }
    );
    await expect(hostVenueRequestUpdates(hostId)).resolves.toEqual([]);
    await expect(hostVenueRequestUpdates(hostId, id)).resolves.toMatchObject([{ reason: 'No photos', own_venue: true }]);
  });
});

describe('the pod write paths', () => {
  const create = { host_venue: typed, pod_hosts_id: [] as string[], club_id: 'x' };

  it('creates a host’s pod at their own venue off sale, holding no venue or slot, and queues the checks', async () => {
    const hostId = await seedHost(RATE);
    const start = Date.now() + 3 * DAY_MS;

    const created = await podService.create(
      {
        pod_title: 'Terrace board games',
        club_id: String(new Types.ObjectId()),
        location_id: String(new Types.ObjectId()),
        pod_hosts_id: [hostId],
        pod_mode: 'PHYSICAL',
        pod_description: 'An evening of friendly board games',
        pod_type: 'PAID',
        pod_amount: 500,
        no_of_spots: 8,
        pod_date_time: new Date(start).toISOString(),
        pod_end_date_time: new Date(start + 7_200_000).toISOString(),
        pod_images_and_videos: [{ url: 'https://cdn.test/pod.jpg', type: 'IMAGE' }],
        host_venue: typed,
      },
      { source: 'HOST', actorUserId: hostId }
    );

    const pod = await PodModel.findById(created!.id).lean();
    expect(pod).toMatchObject({ venue_approval_status: 'PENDING', is_active: false, venue_id: null, venue_slot_id: null });
    expect(pod?.host_venue).toMatchObject({
      name: 'Terrace Room',
      commission_pct: 18,
      review: expect.objectContaining({ status: 'PENDING' }),
    });
    expect(checks.queueHostVenueChecks).toHaveBeenCalledWith(created!.id);
  });

  it('is for a host, in person, with no Duncit venue', async () => {
    const hostId = await seedHost(RATE);
    const input = { ...create, pod_hosts_id: [hostId], location_id: 'loc' };
    await expect(hostVenueForCreate({ pod_hosts_id: [hostId] }, 'PHYSICAL', 'HOST')).resolves.toBeNull();
    await expect(hostVenueForCreate(input, 'PHYSICAL', 'ADMIN')).rejects.toThrow('Only a host');
    await expect(hostVenueForCreate(input, 'VIRTUAL', 'HOST')).rejects.toThrow('in-person');
    await expect(hostVenueForCreate({ ...input, venue_id: 'v' }, 'PHYSICAL', 'HOST')).rejects.toThrow('cannot also book');
    await expect(hostVenueForCreate(input, 'PHYSICAL', 'HOST')).resolves.toMatchObject({
      commission_pct: 18,
      venue_key: 'address:14 vipul khand',
      review: expect.objectContaining({ status: 'PENDING' }),
    });
  });

  it('is refused while no external-venue rate is configured', async () => {
    const hostId = await seedHost();
    await expect(
      hostVenueForCreate({ ...create, pod_hosts_id: [hostId], location_id: 'loc' }, 'PHYSICAL', 'HOST')
    ).rejects.toThrow('not available yet');
  });

  it('reviews a resubmit of the same venue afresh, and drops it for a Duncit venue or online', async () => {
    const hostId = await seedHost(RATE);
    const doc = (await PodModel.findById(await seedPod(hostId)))!;
    await expect(hostVenueForResubmit(doc, {}, 'PHYSICAL', hostId)).resolves.toMatchObject({ name: 'Terrace Room', rounds: [] });
    await expect(hostVenueForResubmit(doc, { venue_id: 'v' }, 'PHYSICAL', hostId)).resolves.toBeNull();
    await expect(hostVenueForResubmit(doc, {}, 'VIRTUAL', hostId)).resolves.toBeNull();
  });

  it('stops waiting on a review once a portal edit moves the pod to a Duncit venue', () => {
    const doc = { host_venue: {} as never, venue_id: 'v', venue_approval_status: 'DECLINED', venue_decline_reason: 'x', is_active: false };
    dropHostVenueAfterEdit(doc, {}, false);
    expect(doc).toMatchObject({ host_venue: null, venue_approval_status: 'NONE', venue_decline_reason: null, is_active: true });
    const rerouted = { host_venue: {} as never, venue_id: 'v', venue_approval_status: 'PENDING', is_active: false };
    dropHostVenueAfterEdit(rerouted, {}, true);
    expect(rerouted).toMatchObject({ host_venue: null, venue_approval_status: 'PENDING' });
  });
});

describe('saved venues', () => {
  it('offers each place once, latest first, to its own lead host only', async () => {
    const hostId = await seedHost();
    const at = (daysAgo: number) => ({ status: 'APPROVED' as const, submitted_at: new Date(Date.now() - daysAgo * DAY_MS), reason: '' });
    await seedPod(hostId, {}, { name: 'Old name', review: at(5) });
    const latest = await seedPod(hostId, {}, { name: 'New name', review: at(2) });
    await seedPod(hostId, { deleted_at: new Date() }, { venue_key: 'place:p1', google_place_id: 'p1', name: 'Cafe', review: at(1) });
    await seedPod(await seedHost(), {}, { venue_key: 'place:other' });

    const saved = await myHostVenues(hostId);
    expect(saved.map((venue) => venue.name)).toEqual(['Cafe', 'New name']);
    expect(saved[1]).toMatchObject({ id: latest, review_status: 'APPROVED', image_urls: ['https://cdn.test/a.jpg'] });
    await expect(myHostVenues(await seedHost())).resolves.toEqual([]);
  });
});

describe('a pod whose date passed unapproved', () => {
  it('is closed once and the host told, waiting or already rejected', async () => {
    const hostId = await seedHost();
    const past = { pod_date_time: new Date(Date.now() - DAY_MS) };
    const waiting = await seedPod(hostId, past);
    const rejected = await seedPod(
      hostId,
      { ...past, venue_approval_status: 'DECLINED', venue_decline_reason: 'No photos' },
      { review: { status: 'REJECTED', submitted_at: new Date(), reason: 'No photos' } }
    );
    await seedPod(hostId);

    await expect(runHostVenueExpirySweep()).resolves.toBe(2);
    const first = await PodModel.findById(waiting).lean();
    expect(first).toMatchObject({ venue_approval_status: 'DECLINED', is_active: false });
    expect(first?.host_venue?.closed_at).toBeInstanceOf(Date);
    expect((await PodModel.findById(rejected).lean())?.venue_decline_reason).toBe('No photos');
    expect(notify).toHaveBeenCalledTimes(2);
    await expect(runHostVenueExpirySweep()).resolves.toBe(0);
    await expect(hostVenueRequestUpdates(hostId)).resolves.toEqual([]);
  });

  it('carries on past a pod that fails, and a notice that cannot be sent', async () => {
    const hostId = await seedHost();
    await seedPod(hostId, { pod_date_time: new Date(Date.now() - DAY_MS) });
    notify.mockRejectedValueOnce(new Error('inbox down'));
    await expect(runHostVenueExpirySweep()).resolves.toBe(1);
    await seedPod(hostId, { pod_date_time: new Date(Date.now() - DAY_MS) });
    jest.spyOn(PodModel, 'findOneAndUpdate').mockRejectedValueOnce(new Error('db') as never);
    await expect(runHostVenueExpirySweep()).resolves.toBe(0);
  });
});
