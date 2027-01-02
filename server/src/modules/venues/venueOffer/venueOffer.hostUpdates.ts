/**
 * What a host has to hear about their venue booking requests: the venue sent a
 * counter that waits on them, the venue rejected the request, or nobody answered
 * in time and it cancelled itself. Only the caller's own pods (their hosts, the
 * same people who may answer a counter), and only what the pod pages already
 * show them: no venue contact is read here.
 */
import { Types } from 'mongoose';
import { PodModel, type IPod } from '@modules/pods/pod/pod.model';
import { ownVenueRejections } from '@modules/venues/hostVenue/hostVenue.hostUpdates';
import type { IVenueRequestOutcome } from '@modules/pods/pod/pod.requestOutcome';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { VenueSlotModel, type IVenueSlot } from '@modules/venues/venueSlot/venueSlot.model';
import { currentOfferModel } from './venueOffer.types';

/** How long a rejected or cancelled request is still put in front of its host. */
export const HOST_UPDATE_SHOWN_MS = 7 * 86_400_000;

export type HostVenueRequestKind = 'COUNTERED' | IVenueRequestOutcome['kind'];

type HostPod = Pick<
  IPod,
  | 'pod_title'
  | 'pod_type'
  | 'no_of_spots'
  | 'venue_id'
  | 'venue_approval_status'
  | 'venue_decline_reason'
  | 'venue_request_outcome'
> & { _id: Types.ObjectId };

const POD_FIELDS = 'pod_title pod_type no_of_spots venue_id venue_approval_status venue_decline_reason venue_request_outcome';

const termsOut = (terms: IVenueRequestOutcome['terms'], spaceLabel: string) =>
  terms
    ? {
        model: currentOfferModel(terms.model),
        rate: terms.rate,
        pets: !!terms.pets,
        offerings: [...(terms.offerings ?? [])],
        note: terms.note ?? '',
        space_label: spaceLabel,
      }
    : null;

const podOut = (pod: HostPod, venueName: string) => ({
  pod_id: String(pod._id),
  pod_title: pod.pod_title ?? '',
  pod_type: pod.pod_type ?? '',
  no_of_spots: pod.no_of_spots ?? 0,
  venue_id: String(pod.venue_id),
  venue_name: venueName,
  own_venue: false,
});

/** A counter still waiting on the host: its window, their own terms and the time left. */
function counteredRow(pod: HostPod, slot: IVenueSlot, venueName: string, now: number) {
  const offer = slot.offer!;
  const deadline = offer.expires_at ?? slot.start_at;
  return {
    ...podOut(pod, venueName),
    kind: 'COUNTERED' as HostVenueRequestKind,
    start_at: slot.start_at.toISOString(),
    end_at: slot.end_at.toISOString(),
    reason: null as string | null,
    happened_at: (offer.counter?.at ?? slot.updated_at ?? slot.start_at).toISOString(),
    auto_cancel_in_seconds: Math.max(0, Math.floor((deadline.getTime() - now) / 1000)) as number | null,
    terms: termsOut(offer, slot.space_label ?? ''),
  };
}

function declinedRow(pod: HostPod, outcome: IVenueRequestOutcome, venueName: string) {
  return {
    ...podOut(pod, venueName),
    kind: outcome.kind as HostVenueRequestKind,
    start_at: outcome.start_at.toISOString(),
    end_at: outcome.end_at.toISOString(),
    // An expiry's reason is the server's own sentence; the clients word it themselves.
    reason: outcome.kind === 'REJECTED' ? pod.venue_decline_reason || null : null,
    happened_at: outcome.at.toISOString(),
    auto_cancel_in_seconds: null as number | null,
    terms: termsOut(outcome.terms, outcome.space_label),
  };
}

export type HostVenueRequestUpdate = ReturnType<typeof counteredRow>;

/** Counters still open, by pod: not past their answer time, for a window not yet begun. */
async function openCounters(pods: HostPod[], now: Date) {
  const ids = pods.filter((pod) => pod.venue_approval_status === 'PENDING').map((pod) => pod._id);
  if (ids.length === 0) return new Map<string, IVenueSlot>();
  const slots = await VenueSlotModel.find({
    booked_by_pod_id: { $in: ids },
    status: 'PENDING',
    'offer.status': 'COUNTERED',
    start_at: { $gt: now },
  });
  // The expiry sweep runs on an interval: an overdue counter can no longer be answered.
  const open = slots.filter((slot) => !slot.offer?.expires_at || slot.offer.expires_at > now);
  return new Map(open.map((slot) => [String(slot.booked_by_pod_id), slot]));
}

/** The soonest deadline first, then the newest news. */
const byUrgency = (a: HostVenueRequestUpdate, b: HostVenueRequestUpdate) =>
  (a.auto_cancel_in_seconds ?? Number.MAX_SAFE_INTEGER) - (b.auto_cancel_in_seconds ?? Number.MAX_SAFE_INTEGER) ||
  b.happened_at.localeCompare(a.happened_at);

/** The caller's requests to onboarded venues that still need them. */
async function partnerVenueUpdates(userId: string, now: Date, podId?: string) {
  const pods = await PodModel.find({
    pod_hosts_id: new Types.ObjectId(userId),
    deleted_at: null,
    venue_id: { $ne: null },
    venue_approval_status: { $in: ['PENDING', 'DECLINED'] },
    ...(podId ? { _id: new Types.ObjectId(podId) } : {}),
  })
    .select(POD_FIELDS)
    .lean<HostPod[]>();
  if (pods.length === 0) return [];

  const counters = await openCounters(pods, now);
  const isNews = (outcome: IVenueRequestOutcome) =>
    !!podId || (outcome.kind !== 'HOST_REJECTED' && now.getTime() - outcome.at.getTime() <= HOST_UPDATE_SHOWN_MS);

  const venues = await VenueModel.find({ _id: { $in: pods.map((pod) => pod.venue_id) } })
    .select('venue_name')
    .lean();
  const names = new Map(venues.map((venue) => [String(venue._id), venue.venue_name ?? '']));

  return pods.flatMap((pod) => {
    const name = names.get(String(pod.venue_id)) ?? '';
    const slot = counters.get(String(pod._id));
    if (slot) return [counteredRow(pod, slot, name, now.getTime())];
    const outcome = pod.venue_request_outcome;
    if (pod.venue_approval_status !== 'DECLINED' || !outcome || !isNews(outcome)) return [];
    return [declinedRow(pod, outcome, name)];
  });
}

/**
 * The caller's updates, onboarded venues and their own alike. With `podId` (the
 * slot request page) that one pod is read whatever its age, a counter they
 * turned down themselves included; the list (the home card) leaves that one out
 * and drops old news.
 */
export async function hostVenueRequestUpdates(userId: string, podId?: string): Promise<HostVenueRequestUpdate[]> {
  if (podId !== undefined && !Types.ObjectId.isValid(podId)) return [];
  const now = new Date();
  const [partner, own] = await Promise.all([
    partnerVenueUpdates(userId, now, podId),
    ownVenueRejections(userId, new Date(now.getTime() - HOST_UPDATE_SHOWN_MS), podId),
  ]);
  return [...partner, ...own].sort(byUrgency);
}
