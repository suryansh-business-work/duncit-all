/**
 * What a host is told about their venue booking requests: a counter waiting on
 * them, a rejection, or a request that timed out — read from their own pods only.
 */
import { Types } from 'mongoose';
import { venueOfferService } from '../../venueOffer.service';
import { venueOfferResolvers } from '../../venueOffer.resolver';
import { HOST_UPDATE_SHOWN_MS, hostVenueRequestUpdates } from '../../venueOffer.hostUpdates';
import { runSlotRequestExpirySweep } from '../../../venueSlot/venueSlot.expiry';
import { venueSlotService } from '../../../venueSlot/venueSlot.service';
import { VenueSlotModel } from '../../../venueSlot/venueSlot.model';
import { VenueModel } from '../../../venue/venue.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import * as emailService from '@services/email/email.service';
import { makeContext } from '@test/harness';
import { eventually, offerLines, placeOffer, seedWorld, stubOfferMessages, type OfferMessages, type World } from './offerWorld.fixture';

const DAY_MS = 86_400_000;
const COUNTER = { model: 'PER_GUEST', rate: 650, min_guests: 8, offerings: ['Projector'] };

let messages: OfferMessages;

beforeEach(() => {
  messages = stubOfferMessages();
  jest.spyOn(emailService, 'sendEmail').mockResolvedValue({ skipped: false } as never);
});

afterEach(() => {
  jest.restoreAllMocks();
});

/** A move's chat line is written after the move returns: wait, so it cannot land in the next test. */
const recorded = (w: World, event: string) =>
  eventually(async () => expect((await offerLines(w.podId)).some((line) => line.offer?.event === event)).toBe(true));

async function counteredWorld() {
  const w = await seedWorld();
  const slotId = await placeOffer(messages, w);
  await venueOfferService.counter(w.ownerId, slotId, COUNTER, '', 1);
  await recorded(w, 'COUNTER');
  return { w, slotId };
}

/** A pod already declined, as the decline write leaves it. */
async function declinedPod(hostId: string, outcome: Record<string, unknown> | null) {
  const pod = await PodModel.create({
    pod_id: `pod-${new Types.ObjectId().toString()}`,
    pod_title: 'Chess night',
    pod_hosts_id: [new Types.ObjectId(hostId)],
    club_id: new Types.ObjectId(),
    pod_description: 'An evening of friendly chess',
    pod_date_time: new Date(Date.now() + DAY_MS),
    pod_type: 'PAID',
    venue_id: new Types.ObjectId(),
    is_active: false,
    venue_approval_status: 'DECLINED',
    venue_request_outcome: outcome,
  });
  return String(pod._id);
}

const outcome = (agoMs: number, over: Record<string, unknown> = {}) => ({
  kind: 'REJECTED',
  at: new Date(Date.now() - agoMs),
  start_at: new Date(Date.now() + DAY_MS),
  end_at: new Date(Date.now() + DAY_MS + 7_200_000),
  space_label: '',
  terms: null,
  ...over,
});

describe('a venue counter waiting on the host', () => {
  it('is put in front of them with the window, their own terms and the time left', async () => {
    const { w, slotId } = await counteredWorld();
    const slot = await VenueSlotModel.findById(slotId).lean();

    const rows = await hostVenueRequestUpdates(w.hostId);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: 'COUNTERED',
      pod_id: w.podId,
      pod_title: 'Rooftop Jam',
      pod_type: 'PAID',
      no_of_spots: 20,
      venue_id: w.venueId,
      venue_name: 'Sky Deck',
      start_at: slot!.start_at.toISOString(),
      end_at: slot!.end_at.toISOString(),
      reason: null,
      // What a new request starts from: the host's own terms. The counter itself is read from the offer.
      terms: { model: 'PER_GUEST', rate: 500, pets: false, offerings: ['Projector', 'Snacks for 20'], space_label: '' },
    });
    // The venue gave the host 12 hours to answer.
    expect(rows[0].auto_cancel_in_seconds).toBeGreaterThan(43_000);
    expect(rows[0].auto_cancel_in_seconds).toBeLessThanOrEqual(43_200);
    // The venue owner is not a host of the pod.
    await expect(hostVenueRequestUpdates(w.ownerId)).resolves.toEqual([]);
  });

  it('is no longer offered once its answer time has passed', async () => {
    const { w, slotId } = await counteredWorld();
    await VenueSlotModel.updateOne({ _id: slotId }, { $set: { 'offer.expires_at': new Date(Date.now() - 1000) } });

    await expect(hostVenueRequestUpdates(w.hostId)).resolves.toEqual([]);
  });

  it('falls back to the slot start and to empty values where a record is missing them', async () => {
    const { w, slotId } = await counteredWorld();
    await VenueSlotModel.collection.updateOne(
      { _id: new Types.ObjectId(slotId) },
      {
        $set: { space_label: null, 'offer.offerings': null, 'offer.note': null, 'offer.pets': null },
        $unset: { 'offer.expires_at': '', 'offer.counter.at': '', updated_at: '' },
      }
    );
    await PodModel.collection.updateOne({ _id: new Types.ObjectId(w.podId) }, { $unset: { pod_title: '', pod_type: '', no_of_spots: '' } });
    await VenueModel.collection.updateOne({ _id: new Types.ObjectId(w.venueId) }, { $unset: { venue_name: '' } });
    const slot = await VenueSlotModel.findById(slotId).lean();

    const [row] = await hostVenueRequestUpdates(w.hostId);

    expect(row).toMatchObject({
      pod_title: '',
      pod_type: '',
      no_of_spots: 0,
      venue_name: '',
      happened_at: slot!.start_at.toISOString(),
      terms: { pets: false, offerings: [], note: '', space_label: '' },
    });
    // No clock of its own: the start is the deadline, three days out.
    expect(row.auto_cancel_in_seconds).toBeGreaterThan(DAY_MS / 1000);
  });

  it('dates the news by the slot’s last write when the counter carries no time', async () => {
    const { w, slotId } = await counteredWorld();
    await VenueSlotModel.collection.updateOne({ _id: new Types.ObjectId(slotId) }, { $unset: { 'offer.counter.at': '' } });
    const slot = await VenueSlotModel.findById(slotId).lean();

    const [row] = await hostVenueRequestUpdates(w.hostId);

    expect(row.happened_at).toBe(slot!.updated_at!.toISOString());
  });

  it('that the host turns down shows only on that pod’s own page', async () => {
    const { w } = await counteredWorld();
    await venueOfferService.hostReject(w.hostId, w.podId, 'Too costly', 2);
    await recorded(w, 'DECLINED');

    await expect(hostVenueRequestUpdates(w.hostId)).resolves.toEqual([]);
    const [row] = await hostVenueRequestUpdates(w.hostId, w.podId);
    expect(row).toMatchObject({ kind: 'HOST_REJECTED', reason: null, auto_cancel_in_seconds: null });
  });
});

describe('a request that ended without a booking', () => {
  it('tells the host the venue rejected it, with the reason and their own terms', async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);
    await venueSlotService.declineRequest(w.ownerId, slotId, 'Closed that day');
    await recorded(w, 'DECLINED');

    const [row] = await hostVenueRequestUpdates(w.hostId);

    expect(row).toMatchObject({
      kind: 'REJECTED',
      venue_name: 'Sky Deck',
      reason: 'Closed that day',
      auto_cancel_in_seconds: null,
      terms: { model: 'PER_GUEST', rate: 500, pets: false, offerings: ['Projector', 'Snacks for 20'], note: 'Keep the AC on', space_label: '' },
    });

    // The venue has since gone and left no reason behind.
    await VenueModel.deleteOne({ _id: w.venueId });
    await PodModel.updateOne({ _id: w.podId }, { $set: { venue_decline_reason: null } });
    await expect(hostVenueRequestUpdates(w.hostId)).resolves.toMatchObject([{ venue_name: '', reason: null }]);
  });

  it('tells the host the time ran out, with no reason of its own', async () => {
    const w = await seedWorld();
    const slotId = await placeOffer(messages, w);
    await VenueSlotModel.updateOne({ _id: slotId }, { $set: { 'offer.expires_at': new Date(Date.now() - 1000) } });
    await runSlotRequestExpirySweep();
    await recorded(w, 'EXPIRED');

    await expect(hostVenueRequestUpdates(w.hostId)).resolves.toMatchObject([{ kind: 'EXPIRED', reason: null }]);
  });

  it('lists an open counter first, then the newest news, and drops old or unrecorded ones', async () => {
    const { w } = await counteredWorld();
    const older = await declinedPod(w.hostId, outcome(2 * DAY_MS));
    const newer = await declinedPod(w.hostId, outcome(DAY_MS, { kind: 'EXPIRED' }));
    const stale = await declinedPod(w.hostId, outcome(HOST_UPDATE_SHOWN_MS + DAY_MS));
    // Declined before outcomes were kept: nothing to say about it.
    await declinedPod(w.hostId, null);

    const rows = await hostVenueRequestUpdates(w.hostId);

    expect(rows.map((row) => row.pod_id)).toEqual([w.podId, newer, older]);
    expect(rows[1].terms).toBeNull();
    // The pod's own page reads it whatever its age.
    await expect(hostVenueRequestUpdates(w.hostId, stale)).resolves.toMatchObject([{ pod_id: stale, kind: 'REJECTED' }]);
  });

  it('reads nothing for a malformed or unknown pod id', async () => {
    const w = await seedWorld();

    await expect(hostVenueRequestUpdates(w.hostId, 'not-an-id')).resolves.toEqual([]);
    await expect(hostVenueRequestUpdates(w.hostId, String(new Types.ObjectId()))).resolves.toEqual([]);
  });
});

describe('the hostVenueRequestUpdates query', () => {
  const query = venueOfferResolvers.Query.hostVenueRequestUpdates;

  it('needs a signed-in user and reads only their own pods', async () => {
    const hostId = String(new Types.ObjectId());
    const podId = await declinedPod(hostId, outcome(DAY_MS));

    await expect(async () => query(undefined, {}, makeContext(null))).rejects.toThrow(/not authenticated/i);
    await expect(query(undefined, {}, makeContext({ id: hostId }))).resolves.toMatchObject([{ pod_id: podId }]);
    await expect(query(undefined, {}, makeContext({ id: String(new Types.ObjectId()) }))).resolves.toEqual([]);
  });
});
