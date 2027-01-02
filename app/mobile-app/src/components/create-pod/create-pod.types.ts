/** Option lists + form value shape for the host Create Pod stepper. */
import type { UseFormReturn } from 'react-hook-form';
import { freeJustificationDefaults, type FreeJustificationValues } from '@duncit/forms/schemas';
import { ownVenueDefaults, type OwnVenueFields } from '@duncit/utils';
import type {
  CreatePodCategoryIconSource,
  CreatePodCategorySource,
  CreatePodClub,
  PodPickerProduct,
} from '@duncit/utils';

import type { CreatePodInput } from '@/generated/graphql/graphql';
import { fallbackT } from '@/i18n/fallback';

/** The only pod types — either one for a physical or a virtual pod. */
export const POD_TYPES = [
  { value: 'FREE', label: fallbackT('mweb.createPod.free') },
  { value: 'PAID', label: fallbackT('mweb.common.paid') },
] as const;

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

/** RN inputs are strings; numbers/dates are parsed by the schema + mapper.
 * `free_reason` / `free_details` / `free_accepted` are the one justification a
 * host gives when the venue offer or the pod itself is FREE. */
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
   * the pod's spots; its window is the pod's start/end. */
  venue_booking_pets: boolean;
  /** Venue offer: how the host pays the venue (a VenueOfferModel), '' until picked. */
  venue_offer_model: string;
  /** Venue offer: the amount typed for that option, in rupees ('' until typed). */
  venue_offer_rate: string;
  /** Venue offer: what the host needs from the venue, one point per line (at least one). */
  venue_offer_offerings: string;
  /** Venue offer: the request note to the venue (optional). */
  venue_offer_note: string;
  /**
   * Venue offer: the fewest PAID guests the pod goes ahead with (the host's own
   * seat never counts), '' = no minimum. Fewer by the booking cutoff and the
   * pod is cancelled with a full refund to every guest.
   */
  min_paid_guests_text: string;
  /** Hidden: the Pod Request whose confirmed slot this pod books ('' = none). */
  partner_request_id: string;
  meeting_platform: string;
  meeting_url: string;
  meeting_notes: string;
  pod_description: string;
  pod_info: string;
  /** Local date-time in `YYYY-MM-DD HH:mm`. */
  pod_date_time_text: string;
  pod_end_date_time_text: string;
  pod_type: string;
  /** Blank until the host types a price — ₹0 is only valid for a FREE pod. */
  pod_amount_text: string;
  no_of_spots_text: string;
  pod_hashtag_text: string;
  media_text: string;
  /** Optional reel video URL — plays in the Explore feed while the pod is live. */
  reel_url: string;
  what_this_pod_offers: string[];
  available_perks: string[];
  products_enabled: boolean;
  product_requests: PodProductRequest[];
  place_charges: PodPlaceCharge[];
  /** Smart Incentive switch — never sent on for a FREE pod. */
  smart_incentive_enabled: boolean;
  /** The Smart Incentive % as typed; '' while the switch is off. */
  smart_incentive_pct: string;
  payment_terms: string;
  /** Client-side publish gate — host must accept the Organizer Terms (last step). */
  agreed_to_terms: boolean;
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
  min_paid_guests_text: '',
  partner_request_id: '',
  meeting_platform: '',
  meeting_url: '',
  meeting_notes: '',
  pod_description: '',
  pod_info: '',
  pod_date_time_text: '',
  pod_end_date_time_text: '',
  // PAID by default — a host chooses Free on Step 4, for either mode.
  pod_type: 'PAID',
  pod_amount_text: '',
  no_of_spots_text: '0',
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
  ...freeJustificationDefaults,
  ...ownVenueDefaults,
};

/** One shape for mWeb and the native app (@duncit/utils). */
export type { CreatePodClub } from '@duncit/utils';

/** A city's locality/zone with its live active-club count. */
export interface CreatePodLocationZone {
  zone_name: string;
  pincode?: string | null;
  active_club_count?: number | null;
}

export interface CreatePodLocation {
  id: string;
  location_name: string;
  city?: string | null;
  state?: string | null;
  location_zones?: CreatePodLocationZone[] | null;
}

/** One flagged issue returned by the AI + rules moderation preflight. */
export interface PodModerationViolation {
  field: string;
  step: string;
  type: string;
  message: string;
  evidence?: string | null;
}

export interface PodModerationResult {
  allowed: boolean;
  violations: PodModerationViolation[];
}

/** A venue partner whose published slots the host can book. */
export interface CreatePodVenue {
  id: string;
  owner_user_id?: string | null;
  venue_name: string;
  venue_type?: string | null;
  /** The picture on the venue's card; none leaves a plain block. */
  cover_image_url?: string | null;
  capacity?: number | null;
  capacity_items?: { label: string; capacity: number }[] | null;
  /** The fewest guests an offer may be for: the venue's own setting, else the platform default. */
  offer_min_guests?: number | null;
  /** The least the venue takes per booking on each pricing basis — shown on the offer step, enforced there. */
  offer_min_business?: readonly { model: string; amount: number }[] | null;
  /** The least one booking's offer must come to (0 = none) — shown on Money's offer step, enforced there. */
  offer_min_spend?: number | null;
  /** Open to free bookings for initiatives: only then does the offer step list Free. Absent from older servers (closed). */
  offer_free_booking?: boolean | null;
  /** Every category the venue hosts: a venue picked on Venue Details offers only the host's categories among them. */
  venue_categories?:
    | readonly {
        super_category_id?: string | null;
        category_id?: string | null;
        sub_category_id?: string | null;
      }[]
    | null;
  location_id?: string | null;
  city?: string | null;
  locality?: string | null;
  address_line1?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
  owner_name?: string | null;
  owner_phone?: string | null;
  owner_email?: string | null;
}

/** One bookable availability slot from the venue partner's calendar. */
export interface CreatePodSlot {
  id: string;
  start_at: string;
  end_at: string;
  /** A whole-day (or whole-date-range) booking. */
  whole_day: boolean;
  price: number;
  /** The venue space/capacity-item this slot is for ('' = whole venue). */
  space_label: string;
  /** Guests this slot's space can hold — drives the pod's No. of spots. */
  capacity: number;
  status: string;
}

/** One of the host's onboarded categories — the host picks which one the pod is for. */
export type CreatePodHostCategory = CreatePodCategorySource;

/** Finance settings that feed the pricing panel (public query). */
export interface CreatePodFinance {
  platform_fee_pct: number;
  gst_pct: number;
  currency_symbol: string;
}

/** A SUB-level category and the fewest people its activity needs (0 = unset).
 * Set by an admin in Category Management; floors the host's spots slider. */
export interface CreatePodSubCategory {
  id: string;
  min_pax: number;
  icon?: string | null;
}

/** A category's admin-set icon (image URL, icon name or emoji) — the What step's tiles. */
export type CreatePodCategoryIcon = CreatePodCategoryIconSource;

/** The catalogue row Step 4's product picker renders. Aliased to the shared
 * shape so the fields the query selects (image, brand, description, stock) and
 * the fields the picker reads cannot drift apart — and so mWeb's twin is the
 * same type, not a second hand-kept copy (rules 27 + 40). */
export type CreatePodProduct = PodPickerProduct;

export type CreatePodForm = UseFormReturn<CreatePodFormValues>;

/** One host a Club Admin may put on a pod — the `clubAdminHostSearch` row. */
export interface PodHostOption {
  user_id: string;
  full_name: string;
  email?: string | null;
}

/**
 * The stepper in Club Admin mode: the club is pinned, drafts are off, hosts
 * may be assigned and the last step writes through the club-admin mutations
 * instead of publishing a draft. mWeb mounts the shared editor over
 * `useClubAdminPodEditor` for the same job (rule 27).
 */
export interface ClubAdminStepperMode {
  club: CreatePodClub;
  initialHosts: PodHostOption[];
  searchHosts: (term: string) => Promise<PodHostOption[]>;
  /**
   * `draft` saves the pod inactive instead of scheduling it — the same thing
   * the portals' "Save draft" does (`buildPodInput(values, { draft })` sets
   * `is_active: false`), which is why the pods list's DRAFT filter has always
   * had rows the app could see but never create (rule 27).
   */
  submit: (
    input: CreatePodInput,
    hostIds: string[],
    options?: { draft?: boolean },
  ) => Promise<void>;
  submitLabel: string;
  busyLabel: string;
  /** The secondary action on the last step. */
  draftLabel: string;
  /** Editing an existing pod: mark every field its host cannot change themselves. */
  lockNotes?: boolean;
}
