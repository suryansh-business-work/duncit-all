/**
 * Create Pod's screens, shared by mWeb and the native app (rules 29 + 56).
 * Each stored step (create-pod-steps) is walked as short screens with one job
 * each: What → Club → Venue → Time → Offer → Ticket → Pod page → Review.
 *
 * Only the UI is split. A draft still stores the four-step number, so drafts
 * saved here open in every app version, and every field is validated on the
 * screen that draws it.
 */
import { clampCreatePodStep } from './create-pod-steps';

export type CreatePodScreen = 'category' | 'place' | 'venue' | 'time' | 'offer' | 'ticket' | 'page' | 'review';

/** Every screen, in the order a host walks them. */
export const CREATE_POD_SCREENS: readonly CreatePodScreen[] = [
  'category',
  'place',
  'venue',
  'time',
  'offer',
  'ticket',
  'page',
  'review',
];

/** The stored step each screen belongs to. */
export const CREATE_POD_SCREEN_STEP: Readonly<Record<CreatePodScreen, number>> = {
  category: 0,
  place: 1,
  venue: 1,
  time: 1,
  offer: 2,
  ticket: 2,
  page: 3,
  review: 3,
};

/** The fields each screen draws, and so validates before the host leaves it. */
export const CREATE_POD_SCREEN_FIELDS = {
  category: ['host_category_key', 'pod_mode'],
  place: ['location_id', 'locality', 'club_id'],
  venue: [
    'venue_source',
    'own_venue_name',
    'own_venue_address',
    'own_venue_landmark',
    'venue_id',
    'venue_space_label',
    'meeting_platform',
    'meeting_url',
    'meeting_notes',
  ],
  time: ['venue_slot_id', 'pod_date_time', 'pod_end_date_time', 'no_of_spots'],
  offer: ['venue_offer_model', 'venue_offer_rate', 'venue_offer_offerings', 'venue_offer_note'],
  ticket: [
    'min_paid_guests',
    'pod_type',
    'pod_amount',
    'place_charges',
    'smart_incentive_enabled',
    'smart_incentive_pct',
    'payment_terms',
    'products_enabled',
    'product_requests',
  ],
  page: [
    'pod_title',
    'pod_description',
    'media_text',
    'reel_url',
    'pod_hashtag_text',
    'pod_info',
    'what_this_pod_offers',
    'available_perks',
  ],
  review: ['agreed_to_terms'],
} as const satisfies Record<CreatePodScreen, readonly string[]>;

const JUSTIFICATION_FIELDS = ['free_reason', 'free_details', 'free_accepted'] as const;

/** The screens this pod walks: a pod that sends its venue no offer has no Offer screen. */
export const createPodScreens = (sendsOffer: boolean): readonly CreatePodScreen[] =>
  sendsOffer ? CREATE_POD_SCREENS : CREATE_POD_SCREENS.filter((screen) => screen !== 'offer');

/** The screen a stored step opens on. */
export const createPodFirstScreen = (step: number | null | undefined, sendsOffer: boolean): CreatePodScreen => {
  const target = clampCreatePodStep(step);
  // Every step has a screen in both walks, so the fallback is never reached.
  return createPodScreens(sendsOffer).find((screen) => CREATE_POD_SCREEN_STEP[screen] === target) as CreatePodScreen;
};

/** How far through its step `screen` is, 0–1: the progress segment's fill. */
export function createPodStepFill(screen: CreatePodScreen, sendsOffer: boolean): number {
  const peers = createPodScreens(sendsOffer).filter(
    (other) => CREATE_POD_SCREEN_STEP[other] === CREATE_POD_SCREEN_STEP[screen],
  );
  return (peers.indexOf(screen) + 1) / peers.length;
}

/**
 * The fields leaving `screen` validates. The free justification is asked once:
 * beside a free venue offer on Offer, else under a free pod's ticket.
 */
export function createPodScreenFields(
  screen: CreatePodScreen,
  free: Readonly<{ venue: boolean; pod: boolean }>,
): string[] {
  const asksWhy = (screen === 'offer' && free.venue) || (screen === 'ticket' && free.pod && !free.venue);
  return asksWhy ? [...CREATE_POD_SCREEN_FIELDS[screen], ...JUSTIFICATION_FIELDS] : [...CREATE_POD_SCREEN_FIELDS[screen]];
}

/** The screen a field is drawn on — where a refused publish sends the host. */
export function createPodScreenForField(field: string, freeVenue = false): CreatePodScreen {
  if ((JUSTIFICATION_FIELDS as readonly string[]).includes(field)) return freeVenue ? 'offer' : 'ticket';
  const found = CREATE_POD_SCREENS.find((screen) => (CREATE_POD_SCREEN_FIELDS[screen] as readonly string[]).includes(field));
  return found ?? 'category';
}

/** The only entry of a list, or null: a choice with one answer is made for the host. */
export const soleOf = <T>(list: readonly T[]): T | null => (list.length === 1 ? (list[0] as T) : null);

/** Catalogue keys for a screen's words. */
export interface CreatePodScreenCopy {
  /** The screen's short name, on the Next button that leads to it. */
  name: string;
  title: string;
  hint: string;
}

/** A virtual pod has no venue, so its venue screen is its meeting and its club is
 * not picked by area; at the host's own venue that screen asks for theirs. */
export function createPodScreenCopy(
  screen: CreatePodScreen,
  podMode: string | null | undefined,
  ownVenue = false,
): CreatePodScreenCopy {
  const base = `mweb.createPod.screen.${screen}`;
  const virtual = podMode === 'VIRTUAL';
  const meeting = virtual && screen === 'venue';
  const own = ownVenue && !virtual && screen === 'venue';
  let suffix = '';
  if (meeting) suffix = 'Virtual';
  else if (own) suffix = 'Own';
  return {
    name: `${base}.${meeting ? 'nameVirtual' : 'name'}`,
    title: `${base}.title${suffix}`,
    hint: `${base}.hint${virtual && screen === 'place' ? 'Virtual' : suffix}`,
  };
}
