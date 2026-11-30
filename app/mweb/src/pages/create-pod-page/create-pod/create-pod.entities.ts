/** The catalogue entities the host Create Pod stepper picks from. */
import type { CreatePodCategoryIconSource, CreatePodCategorySource } from '@duncit/utils';

/** One shape for mWeb and the native app (@duncit/utils). */
export type { CreatePodClub } from '@duncit/utils';

/** Rich location shape — enough for the header-style LocationDialog picker. */
export interface CreatePodLocation {
  id: string;
  location_name: string;
  city?: string | null;
  state?: string | null;
  state_code?: string | null;
  country?: string | null;
  country_code?: string | null;
  location_image?: string | null;
  location_pincode?: string | null;
  active_club_count?: number | null;
  location_zones?: CreatePodLocationZone[] | null;
}

/** A city's locality/zone — what step 1's Locality dropdown lists. */
export interface CreatePodLocationZone {
  zone_name: string;
  pincode?: string | null;
  active_club_count?: number | null;
}

/** A venue partner whose published slots the host can book. */
export interface CreatePodVenue {
  id: string;
  owner_user_id?: string | null;
  venue_name: string;
  venue_type?: string | null;
  capacity?: number | null;
  capacity_items?: { label: string; capacity: number }[] | null;
  /** The fewest guests an offer may be for: the venue's own setting, else the platform default. */
  offer_min_guests?: number | null;
  /** The least the venue takes per booking on each pricing basis — shown on the offer step, enforced there. */
  offer_min_business?: { model: string; amount: number }[] | null;
  /** The least one booking's offer must come to (0 = none) — shown on the offer step, enforced there. */
  offer_min_spend?: number | null;
  /** Open to free bookings for initiatives: only then does the offer step list Free. Absent from older servers (closed). */
  offer_free_booking?: boolean | null;
  /** Every category the venue hosts: a venue picked on Venue Details offers only the host's categories among them. */
  venue_categories?: { super_category_id?: string | null; category_id?: string | null; sub_category_id?: string | null }[] | null;
  cover_image_url?: string | null;
  location_id?: string | null;
  city?: string | null;
  locality?: string | null;
  address_line1?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
  lat?: number | null;
  lng?: number | null;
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

/** A SUB-level category and the fewest people its activity needs (0 = unset).
 * Set by an admin in Category Management; floors the host's spots slider. */
export interface CreatePodSubCategory {
  id: string;
  min_pax: number;
  icon?: string | null;
}

/** A category's admin-set icon (image URL, MUI icon name or emoji) — the What step's tiles. */
export type CreatePodCategoryIcon = CreatePodCategoryIconSource;
