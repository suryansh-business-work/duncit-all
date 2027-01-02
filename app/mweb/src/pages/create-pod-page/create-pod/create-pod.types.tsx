/** Shared option lists + form value shape for the host Create Pod stepper. */
import type { UseFormReturn } from 'react-hook-form';
import { freeJustificationDefaults, type FreeJustificationValues } from '@duncit/forms/schemas';
import { createPodOffersFreeVenue, ownVenueDefaults, type OwnVenueFields, type PodPickerProduct } from '@duncit/utils';
import type { Translate } from '../../../i18n/fallback';
export type {
  CreatePodClub,
  CreatePodLocation,
  CreatePodLocationZone,
  CreatePodVenue,
  CreatePodSlot,
  CreatePodHostCategory,
  PodModerationViolation,
  PodModerationResult,
  CreatePodSubCategory,
  CreatePodCategoryIcon,
} from './create-pod.entities';

export const podTypes = (t: Translate) => [
  { value: 'FREE', label: t('mweb.createPod.free') },
  { value: 'PAID', label: t('mweb.common.paid') },
] as const;

/** The only pod types — FREE and PAID. */
export const POD_TYPE_VALUES = new Set<string>(['FREE', 'PAID']);

export const isFreePodType = (podType?: string | null) => podType === 'FREE';

/** The values the free rules read: the pod's type and, for its venue, the offer that applies. */
type FreeSource = Pick<CreatePodFormValues, 'pod_type' | 'pod_mode' | 'venue_slot_id' | 'partner_request_id' | 'venue_offer_model'> &
  Partial<Pick<CreatePodFormValues, 'venue_source'>>;

/** The pod sends its venue an offer (physical, not a held slot) and asks for the venue free — which locks the ticket to Free. */
export const offersFreeVenue = (values: Readonly<FreeSource>) => createPodOffersFreeVenue(values);

/** Whether the host owes Duncit's free justification: the pod is free, or its venue is. */
export const needsFreeJustification = (values: Readonly<FreeSource>) =>
  isFreePodType(values.pod_type) || offersFreeVenue(values);

/** Where the form holds the justification — one set of fields for a free pod and a free venue alike. */
export const FREE_JUSTIFICATION_NAMES = {
  reason: 'free_reason',
  details: 'free_details',
  accepted: 'free_accepted',
} as const;

export interface PodProductRequest {
  product_id: string;
  quantity: number;
}

export interface PodPlaceCharge {
  label: string;
  amount: number;
  note: string;
  /** True: every guest pays. False: only if used. Null or missing: not said yet. */
  is_mandatory?: boolean | null;
}

/** `free_reason` / `free_details` / `free_accepted`: why the pod or its venue is
 * free and the host's acceptance of the free policy — asked on the step that
 * makes it free (the venue offer or Pricing), the same three fields for both. */
export interface CreatePodFormValues extends FreeJustificationValues, OwnVenueFields {
  /** Pod location — defaults to the host's selected location; filters clubs + venues. */
  location_id: string;
  /** Optional locality within the city — narrows clubs to that zone. */
  locality: string;
  /** Which of the host's onboarded categories this pod is for: `${super}|${sub}`. */
  host_category_key: string;
  pod_title: string;
  club_id: string;
  pod_mode: 'PHYSICAL' | 'VIRTUAL';
  venue_id: string;
  /** The venue partner's availability slot the pod books (physical pods). */
  venue_slot_id: string;
  /** Selected venue space/type (a capacity item label) — drives No. of spots. */
  venue_space_label: string;
  /** Venue offer (no slot id): whether pets come (pet fee). Its guests are
   * the pod's spots; its window is pod_date_time..pod_end_date_time. */
  venue_booking_pets: boolean;
  /** Venue offer: how the host pays the venue (a VenueOfferModel, FREE included), '' until picked. */
  venue_offer_model: string;
  /** Venue offer: the amount typed for that option, in rupees ('' until typed; unused for a free venue). */
  venue_offer_rate: string;
  /** Venue offer: what the host needs from the venue, one point per line (at least one). */
  venue_offer_offerings: string;
  /** Venue offer: the request note to the venue (optional). */
  venue_offer_note: string;
  /** Venue offer for a paid pod: the fewest paid guests it goes ahead with, typed ('' for none). */
  min_paid_guests: string;
  meeting_platform: string;
  meeting_url: string;
  meeting_notes: string;
  pod_description: string;
  pod_info: string;
  pod_date_time: Date | null;
  pod_end_date_time: Date | null;
  pod_type: string;
  /** Blank (null) until the host types a price — ₹0 is only valid for a FREE pod. */
  pod_amount: number | null;
  no_of_spots: number;
  pod_hashtag_text: string;
  media_text: string;
  /** Optional hosted reel video URL — shows in Explore while the pod is live. */
  reel_url: string;
  what_this_pod_offers: string[];
  available_perks: string[];
  products_enabled: boolean;
  product_requests: PodProductRequest[];
  place_charges: PodPlaceCharge[];
  /** Smart Incentive: a one-time offer to members still deciding, off by default. */
  smart_incentive_enabled: boolean;
  /** The discount as typed ('' until typed) — `smartIncentiveInput` sends it as a number. */
  smart_incentive_pct: string;
  payment_terms: string;
  /** Client-side publish gate — host must accept the Organizer Terms (last step). */
  agreed_to_terms: boolean;
  /** Hidden: the Pod Request this pod answers ('' when none) — the server books its confirmed slot. */
  partner_request_id: string;
}

export const blankCreatePodForm: CreatePodFormValues = {
  location_id: '',
  locality: '',
  host_category_key: '',
  pod_title: '',
  club_id: '',
  pod_mode: 'PHYSICAL',
  venue_id: '',
  venue_slot_id: '',
  venue_space_label: '',
  venue_booking_pets: false,
  venue_offer_model: '',
  venue_offer_rate: '',
  venue_offer_offerings: '',
  venue_offer_note: '',
  min_paid_guests: '',
  meeting_platform: '',
  meeting_url: '',
  meeting_notes: '',
  pod_description: '',
  pod_info: '',
  pod_date_time: null,
  pod_end_date_time: null,
  // PAID by default — a host chooses Free on Step 4, for either mode.
  pod_type: 'PAID',
  pod_amount: null,
  no_of_spots: 0,
  pod_hashtag_text: '',
  media_text: '',
  reel_url: '',
  what_this_pod_offers: [],
  available_perks: [],
  products_enabled: false,
  product_requests: [],
  place_charges: [],
  smart_incentive_enabled: false,
  smart_incentive_pct: '',
  payment_terms: '',
  agreed_to_terms: false,
  partner_request_id: '',
  ...freeJustificationDefaults,
  ...ownVenueDefaults,
};

/** The catalogue row Step 4's product picker renders. Aliased to the shared
 * shape so the fields the query selects (image, brand, description, stock) and
 * the fields the picker reads cannot drift apart — and so native's twin is the
 * same type, not a second hand-kept copy (rules 27 + 40). */
export type CreatePodProduct = PodPickerProduct;

export type CreatePodForm = UseFormReturn<CreatePodFormValues>;
