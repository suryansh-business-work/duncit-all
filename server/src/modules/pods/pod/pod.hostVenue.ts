/**
 * The host's own venue (venues/hostVenue) on the pod write paths. Such a pod
 * holds no venue, slot or offer: it waits as venue-PENDING for Duncit's review,
 * which reads the same booking states every app already understands.
 */
import { GraphQLError } from 'graphql';
import { ClubModel } from '@modules/clubs/club/club.model';
import { cleanHostVenue, hostVenueKey, type HostVenueInput } from '@modules/venues/hostVenue/hostVenue.input';
import type { IHostVenue } from '@modules/venues/hostVenue/hostVenue.model';
import { requireOwnVenueCommission } from '@modules/venues/hostVenue/hostVenue.rates';

/** A new own-venue pod is off sale until a reviewer approves it. */
export const HOST_VENUE_REVIEW_STATE: { pending: boolean; approval: 'PENDING' } = { pending: true, approval: 'PENDING' };

interface VenueChoice {
  host_venue?: HostVenueInput | null;
  venue_id?: unknown;
  venue_slot_id?: unknown;
  venue_offer?: unknown;
  venue_booking?: unknown;
  location_id?: string | null;
  club_id?: unknown;
}

const badInput = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
};

const booksDuncitVenue = (input: VenueChoice) =>
  !!(input.venue_id || input.venue_slot_id || input.venue_offer || input.venue_booking);

function assertOwnVenueShape(input: VenueChoice, podMode: string): void {
  if (podMode !== 'PHYSICAL') badInput('Only an in-person pod can be at an external venue');
  if (booksDuncitVenue(input)) badInput('A pod at an external venue cannot also book a Duncit venue');
}

/** The city the pod is listed in when the host named none: the club's. */
async function clubCity(clubId: unknown): Promise<string | null> {
  const club = await ClubModel.findById(String(clubId)).select('location_id').lean<{ location_id?: unknown }>();
  return club?.location_id ? String(club.location_id) : null;
}

/** Checked details, priced at today's own-venue rate, waiting for review. */
async function sentForReview(details: HostVenueInput, hostUserId: string): Promise<IHostVenue> {
  const cleaned = cleanHostVenue(details);
  return {
    ...cleaned,
    venue_key: hostVenueKey(cleaned),
    commission_pct: await requireOwnVenueCommission(hostUserId),
    review: { status: 'PENDING', submitted_at: new Date(), reason: '' },
    ai: null,
    google_check: null,
  };
}

/** The own venue of a pod being created, or null for every other pod. */
export async function hostVenueForCreate(
  input: VenueChoice & { pod_hosts_id: unknown[] },
  podMode: string,
  source: string | undefined
): Promise<IHostVenue | null> {
  if (!input.host_venue) return null;
  if (source !== 'HOST') badInput('Only a host can add an external venue');
  assertOwnVenueShape(input, podMode);
  input.location_id = input.location_id || (await clubCity(input.club_id));
  return sentForReview(input.host_venue, String(input.pod_hosts_id[0]));
}

/** What was already asked of the host travels with the pod to the next reviewer. */
const withRounds = (doc: { host_venue?: IHostVenue | null }, next: IHostVenue): IHostVenue => ({
  ...next,
  rounds: [...(doc.host_venue?.rounds ?? [])],
});

/**
 * The own venue a resubmitted pod ends up with: the corrected or newly chosen
 * details, the stored ones sent again, or null once it books a Duncit venue or
 * goes online. Every own-venue result is reviewed afresh.
 */
export async function hostVenueForResubmit(
  doc: { host_venue?: IHostVenue | null; location_id?: unknown; club_id: unknown },
  input: VenueChoice,
  nextMode: string,
  userId: string
): Promise<IHostVenue | null> {
  if (input.host_venue) {
    assertOwnVenueShape(input, nextMode);
    const stored = doc.location_id ? String(doc.location_id) : null;
    input.location_id = input.location_id || stored || (await clubCity(doc.club_id));
    return withRounds(doc, await sentForReview(input.host_venue, userId));
  }
  if (!doc.host_venue || nextMode !== 'PHYSICAL' || booksDuncitVenue(input)) return null;
  const { name, address, landmark, google_place_id, image_urls } = doc.host_venue;
  const again = { name, address, landmark, google_place_id, image_urls: [...(image_urls ?? [])] };
  return withRounds(doc, await sentForReview(again, userId));
}

interface RoutedPod {
  host_venue?: IHostVenue | null;
  venue_id?: unknown;
  pod_mode?: string | null;
  venue_approval_status?: string | null;
  venue_decline_reason?: string | null;
  is_active?: boolean | null;
}

/**
 * A portal edit that moves the pod to a Duncit venue, or online, ends its
 * own-venue life. With no booking re-route to set the state, a pod that was
 * waiting on (or refused by) the review no longer waits on anyone.
 */
export function dropHostVenueAfterEdit(doc: RoutedPod, input: { is_active?: boolean }, rerouted: boolean): void {
  if (!doc.host_venue || !(doc.venue_id || doc.pod_mode === 'VIRTUAL')) return;
  doc.host_venue = null;
  if (rerouted || !['PENDING', 'DECLINED'].includes(doc.venue_approval_status ?? '')) return;
  doc.venue_approval_status = 'NONE';
  doc.venue_decline_reason = null;
  doc.is_active = input.is_active ?? true;
}
