import { commissionOverride, commissionSet, commissionWrite } from '@modules/finance/finance/commissionOverride';
import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import {
  DEFAULT_CANCELLATION_TRIGGER_HOURS,
  VenueModel,
  type IVenue,
  type IVenueAutoExtend,
  type IVenueCancellationPolicy,
  type IVenueRules,
  type IVenueSettings,
} from './venue.model';
import { LocationModel } from '@modules/platform/location/location.model';
import { UserModel } from '@modules/access/user/user.model';
import { CategoryModel } from '@modules/pods/category/category.model';
import { PodModel } from '@modules/pods/pod/pod.model';
import { VenueSlotModel } from '@modules/venues/venueSlot/venueSlot.model';
import { SlotTemplateModel } from '@modules/venues/slotTemplate/slotTemplate.model';
import { sendEmail } from '@services/email/email.service';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { transitionEntityId } from '@modules/platform/whatsapp/whatsapp.entity';
import { normalizeBankAccountInput, toBankAccountPub, validatedBankAccountInput } from '@modules/finance/finance/bankAccount';
import { inclusionPatch } from '@modules/finance/finance/pricingInclusion';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import {
  VENUE_AMENITIES,
  VENUE_CAPACITY_ITEM_LIMIT,
  VENUE_CATEGORY_LIMIT,
  VENUE_DOC_TYPES,
  VENUE_FACILITIES,
  VENUE_GSTIN_DOC_TYPE,
  VENUE_GSTIN_PATTERN,
  VENUE_OWN_OPTION_LIMIT,
  VENUE_OWN_OPTION_MAX_LENGTH,
  VENUE_PAN_DOC_TYPE,
  VENUE_SECURITY,
  VENUE_TYPES,
} from './venue.constants';
import {
  dedupeVenueCategories,
  pickVenueCategory,
  venueCategoriesOf,
  venueCategoryMatch,
  type VenueCategoryRef,
} from './venue.categories';
import { notifyEach } from '@services/notify/notify.service';
import { alertBankAccountChanged, bankAccountChanged } from '@modules/finance/finance/bankAccount.notify';
import { getUrlConfigs } from '@config/url-configs';
import { normalizeOfferSettingsInput, toOfferSettingsPub } from './venue.offerSettings';
import { missingToApprove, venueSetupProgress, type VenueSetupField, type VenueSetupProgress } from './venue.setupProgress';
import { normalizeCapacityItems, redactCapacityItemForPublic, toCapacityItemPub, totalCapacity, venueSpaceConfig, type IVenueCapacityItem } from './venue.capacity';
import { linkTableSpaces } from '@modules/venues/venueTable/venueTable.spaces';
import { toStoredBannerKit } from '@modules/venues/bannerKit/bannerKit.pub';
import {
  VENUE_FOOD_INPUT_KEYS,
  buildVenueFoodPatch,
  normalizeVenueVideos,
  redactVenueFoodForPublic,
  toVenueFoodPub,
  venueFoodConfig,
  type VenueFoodInput,
} from './venue.food';
import { applyVenueTaxProfile, toVenueTaxProfilePub, venueGstinInput, type IVenueTaxProfile, type VenueTaxProfileInput } from './venue.tax';
import {
  VENUE_RENTAL_INPUT_KEYS,
  buildVenueRentalPatch,
  redactVenueRentalForPublic,
  toVenueRentalPub,
  venueRentalConfig,
} from './venue.rentals';

const fail = (code: string, message: string): never => {
  throw new GraphQLError(message, { extensions: { code } });
};

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const hhmmToMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const clampInt = (value: unknown, min: number, max: number, fallback: number) => {
  const n = Math.trunc(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

const toRulesPub = (r?: Partial<IVenueRules> | null) => ({
  buffer_minutes: r?.buffer_minutes ?? 0,
  min_notice_minutes: r?.min_notice_minutes ?? 0,
  max_advance_days: r?.max_advance_days ?? 60,
  max_bookings_per_slot: r?.max_bookings_per_slot ?? 1,
  allow_instant_booking: r?.allow_instant_booking ?? true,
  allow_waitlist: r?.allow_waitlist ?? false,
  booking_approval_required: r?.booking_approval_required ?? false,
  allow_multiple_bookings: r?.allow_multiple_bookings ?? false,
});

const toAutoExtendPub = (a?: Partial<IVenueAutoExtend> | null) => ({
  enabled: a?.enabled ?? false,
  template_id: a?.template_id ? String(a.template_id) : null,
  horizon_days: a?.horizon_days ?? 30,
  until: a?.until ?? '',
});

/** The refund ladder, widest window first: the widest band the notice still
 * clears is the one that pays, so reading down the list is reading the refund
 * falling away as the start time gets closer. */
const toRefundTiersPub = (tiers?: IVenueCancellationPolicy['refund_tiers'] | null) =>
  [...(tiers ?? [])]
    .map((tier) => ({ hours_before: tier.hours_before, refund_pct: tier.refund_pct }))
    .sort((a, b) => b.hours_before - a.hours_before);

/** The venue's cancellation bands, widest window first — the order the owner
 * reads them in: the tightest band that still covers the cancellation wins. */
const toCancellationPub = (c?: Partial<IVenueCancellationPolicy> | null) => ({
  reschedule_only: c?.reschedule_only ?? false,
  tiers: [...(c?.tiers ?? [])]
    .map((tier) => ({
      hours_before: tier.hours_before,
      charge_type: tier.charge_type,
      value: tier.value,
    }))
    .sort((a, b) => b.hours_before - a.hours_before),
  trigger_hours: c?.trigger_hours ?? DEFAULT_CANCELLATION_TRIGGER_HOURS,
  refund_tiers: toRefundTiersPub(c?.refund_tiers),
});

const toSettingsPub = (s?: IVenueSettings | null) => ({
  operating_hours: {
    open: s?.operating_hours?.open ?? '09:00',
    close: s?.operating_hours?.close ?? '23:00',
  },
  weekly_off_days: [...(s?.weekly_off_days ?? [])].sort((a, b) => a - b),
  holidays: [...(s?.holidays ?? [])].sort((a, b) => a.localeCompare(b)),
  rules: toRulesPub(s?.rules),
  auto_extend: toAutoExtendPub(s?.auto_extend),
  cancellation: toCancellationPub(s?.cancellation),
  offers: toOfferSettingsPub(s?.offers),
});

function normalizeRulesInput(base: ReturnType<typeof toRulesPub>, input: any) {
  const intField = (value: unknown, min: number, max: number, fallback: number) =>
    value === undefined ? fallback : clampInt(value, min, max, fallback);
  const boolField = (value: unknown, fallback: boolean) =>
    value === undefined ? fallback : Boolean(value);
  return {
    buffer_minutes: intField(input.buffer_minutes, 0, 1440, base.buffer_minutes),
    min_notice_minutes: intField(input.min_notice_minutes, 0, 525_600, base.min_notice_minutes),
    max_advance_days: intField(input.max_advance_days, 1, 60, base.max_advance_days),
    max_bookings_per_slot: intField(input.max_bookings_per_slot, 1, 100_000, base.max_bookings_per_slot),
    allow_instant_booking: boolField(input.allow_instant_booking, base.allow_instant_booking),
    allow_waitlist: boolField(input.allow_waitlist, base.allow_waitlist),
    booking_approval_required: boolField(input.booking_approval_required, base.booking_approval_required),
    allow_multiple_bookings: boolField(input.allow_multiple_bookings, base.allow_multiple_bookings),
  };
}

function normalizeAutoExtendInput(base: ReturnType<typeof toAutoExtendPub>, input: any) {
  const next = { ...base };
  if (input.enabled !== undefined) next.enabled = Boolean(input.enabled);
  if (input.horizon_days !== undefined) {
    next.horizon_days = clampInt(input.horizon_days, 1, 365, base.horizon_days);
  }
  if (input.template_id !== undefined) {
    const raw = input.template_id;
    if (raw === null || String(raw).trim() === '') next.template_id = null;
    else if (Types.ObjectId.isValid(String(raw))) next.template_id = String(raw);
    else fail('BAD_USER_INPUT', 'auto_extend.template_id must be a valid id');
  }
  if (input.until !== undefined) {
    const u = String(input.until).trim();
    if (u !== '' && !ISO_DATE_RE.test(u)) fail('BAD_USER_INPUT', 'auto_extend.until must be YYYY-MM-DD');
    next.until = u;
  }
  return next;
}

function normalizeOperatingHoursInput(input: any) {
  const open = String(input.open ?? '');
  const close = String(input.close ?? '');
  if (!HHMM_RE.test(open) || !HHMM_RE.test(close)) {
    fail('BAD_USER_INPUT', 'Operating hours must be HH:mm (24-hour)');
  }
  if (hhmmToMinutes(open) >= hhmmToMinutes(close)) {
    fail('BAD_USER_INPUT', 'Opening time must be before closing time');
  }
  return { open, close };
}

function normalizeWeeklyOffDaysInput(input: unknown) {
  const days = (input as unknown[]).map((d) => Math.trunc(Number(d)));
  if (days.some((d) => !Number.isFinite(d) || d < 0 || d > 6)) {
    fail('BAD_USER_INPUT', 'weekly_off_days must be integers 0..6 (Sun..Sat)');
  }
  return [...new Set(days)].sort((a, b) => a - b);
}

function normalizeHolidaysInput(input: unknown) {
  const hs = (input as unknown[]).map((h) => String(h).trim());
  if (hs.some((h) => !ISO_DATE_RE.test(h))) {
    fail('BAD_USER_INPUT', 'holidays must be YYYY-MM-DD dates');
  }
  return [...new Set(hs)].sort((a, b) => a.localeCompare(b));
}

/**
 * The refund ladder as the server will hold it: whole-hour windows, percents
 * inside 0-100, widest window first.
 *
 * Two bands sharing a window is refused for the same reason the charge bands
 * refuse it — the reader cannot tell which one pays, and the later one would
 * silently win. Exported so the Onboarding setter and a full settings save
 * validate the ladder identically.
 */
export function normalizeRefundTiers(raw: unknown[]): IVenueCancellationPolicy['refund_tiers'] {
  const tiers = raw.map((entry) => {
    const tier = entry as { hours_before: unknown; refund_pct: unknown };
    const pct = Number(tier.refund_pct);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      fail('BAD_USER_INPUT', 'refund percent must be between 0 and 100');
    }
    return {
      hours_before: clampInt(tier.hours_before, 0, 8760, 0),
      refund_pct: pct,
    };
  });
  const windows = new Set(tiers.map((tier) => tier.hours_before));
  if (windows.size !== tiers.length) {
    fail('BAD_USER_INPUT', 'each refund band needs its own "hours before" window');
  }
  // A statement, not an expression (S4043) — ES2022 has no `toSorted` here.
  tiers.sort((a, b) => b.hours_before - a.hours_before);
  return tiers;
}

function normalizeCancellationInput(base: ReturnType<typeof toCancellationPub>, input: any) {
  const next = { ...base };
  if (input.reschedule_only !== undefined) next.reschedule_only = Boolean(input.reschedule_only);
  if (input.trigger_hours !== undefined) {
    next.trigger_hours = clampInt(input.trigger_hours, 0, 8760, base.trigger_hours);
  }
  if (input.refund_tiers !== undefined) {
    next.refund_tiers = normalizeRefundTiers(input.refund_tiers as unknown[]);
  }
  if (input.tiers !== undefined) {
    const tiers = (input.tiers as unknown[]).map((raw) => {
      const tier = raw as { hours_before: unknown; charge_type: unknown; value: unknown };
      const chargeType = String(tier.charge_type);
      if (chargeType !== 'PERCENT' && chargeType !== 'AMOUNT') {
        fail('BAD_USER_INPUT', 'cancellation charge_type must be PERCENT or AMOUNT');
      }
      const value = Number(tier.value);
      // A percent above 100 would refund the venue more than the booking was
      // worth, so the two charge kinds cannot share one ceiling.
      const ceiling = chargeType === 'PERCENT' ? 100 : 1_000_000;
      if (!Number.isFinite(value) || value < 0 || value > ceiling) {
        fail('BAD_USER_INPUT', 'cancellation charge must be between 0 and ' + ceiling);
      }
      return {
        hours_before: clampInt(tier.hours_before, 0, 8760, 0),
        charge_type: chargeType as IVenueCancellationPolicy['tiers'][number]['charge_type'],
        value,
      };
    });
    // Two bands with the same window is a policy that cannot be read: the later
    // one silently wins. Reject it rather than picking for the owner.
    const windows = new Set(tiers.map((tier) => tier.hours_before));
    if (windows.size !== tiers.length) {
      fail('BAD_USER_INPUT', 'each cancellation band needs its own "hours before" window');
    }
    // A statement, not an expression: `sort` returns the SAME array it just
    // reordered, so `x = y.sort(...)` reads as a copy and is not one (S4043).
    // The server's lib is ES2022, which has no `toSorted` to reach for.
    tiers.sort((a, b) => b.hours_before - a.hours_before);
    next.tiers = tiers;
  }
  return next;
}

type CancellationPub = ReturnType<typeof toCancellationPub>;

/** Whether a save moves Duncit's half of the policy — the auto-cancel trigger
 * or the refund ladder. Both sides are in the pub shape (ladder widest-first,
 * one band per window), so equal terms compare equal band by band. */
function autoCancelTermsChanged(before: CancellationPub, after: CancellationPub) {
  if (before.trigger_hours !== after.trigger_hours) return true;
  if (before.refund_tiers.length !== after.refund_tiers.length) return true;
  return before.refund_tiers.some(
    (tier, i) =>
      tier.hours_before !== after.refund_tiers[i].hours_before ||
      tier.refund_pct !== after.refund_tiers[i].refund_pct
  );
}

function normalizeSettingsInput(current: IVenueSettings | undefined, input: any) {
  const base = toSettingsPub(current);
  const next = { ...base };
  if (input.operating_hours) {
    next.operating_hours = normalizeOperatingHoursInput(input.operating_hours);
  }
  if (input.weekly_off_days !== undefined) {
    next.weekly_off_days = normalizeWeeklyOffDaysInput(input.weekly_off_days);
  }
  if (input.holidays !== undefined) {
    next.holidays = normalizeHolidaysInput(input.holidays);
  }
  if (input.rules) next.rules = normalizeRulesInput(base.rules, input.rules);
  if (input.auto_extend) next.auto_extend = normalizeAutoExtendInput(base.auto_extend, input.auto_extend);
  if (input.cancellation) {
    next.cancellation = normalizeCancellationInput(base.cancellation, input.cancellation);
  }
  if (input.offers) next.offers = normalizeOfferSettingsInput(base.offers, input.offers);
  // Auto-extend can never promise further ahead than slots may be scheduled.
  next.auto_extend = {
    ...next.auto_extend,
    horizon_days: Math.min(next.auto_extend.horizon_days, next.rules.max_advance_days),
  };
  return next;
}

const toVenueCategoryPub = (c?: VenueCategoryRef | null) => ({
  super_category_id: c?.super_category_id ? String(c.super_category_id) : null,
  category_id: c?.category_id ? String(c.category_id) : null,
  sub_category_id: c?.sub_category_id ? String(c.sub_category_id) : null,
  super_category_name: c?.super_category_name ?? '',
  category_name: c?.category_name ?? '',
  sub_category_name: c?.sub_category_name ?? '',
});

const toPub = (v: IVenue) => ({
  id: String(v._id),
  venue_no: v.venue_no ?? null,
  owner_user_id: String(v.owner_user_id),
  venue_name: v.venue_name ?? '',
  venue_type: v.venue_type ?? '',
  capacity: v.capacity ?? 0,
  capacity_items: (v.capacity_items ?? []).map(toCapacityItemPub),
  ...toVenueFoodPub(v),
  ...toVenueRentalPub(v),
  // Primary first. A venue saved before the list existed answers with its one
  // legacy category, so no client ever has to look in two places.
  venue_categories: venueCategoriesOf(v).map(toVenueCategoryPub),
  venue_category: toVenueCategoryPub(v.venue_category),
  description: v.description ?? '',
  amenities: v.amenities ?? [],
  facilities: v.facilities ?? [],
  security: v.security ?? [],
  cover_image_url: v.cover_image_url ?? '',
  gallery: v.gallery ?? [],
  videos: v.videos ?? [],
  // The stored kit; `Venue.banner_kit` resolves the prefill and suggestions from it.
  banner_kit: toStoredBannerKit(v.banner_kit),
  location_id: v.location_id ? String(v.location_id) : null,
  country: v.country ?? 'India',
  country_code: v.country_code ?? 'IN',
  address_line1: v.address_line1 ?? '',
  address_line2: v.address_line2 ?? '',
  city: v.city ?? '',
  state: v.state ?? '',
  state_code: v.state_code ?? '',
  locality: v.locality ?? '',
  postal_code: v.postal_code ?? '',
  lat: v.lat ?? null,
  lng: v.lng ?? null,
  documents: (v.documents ?? []).map((d) => ({
    type: d.type,
    url: d.url,
    uploaded_at: d.uploaded_at?.toISOString?.() ?? '',
  })),
  gstin: v.gstin ?? '',
  tax_profile: toVenueTaxProfilePub(v),
  pan: v.pan ?? '',
  bank_account: toBankAccountPub(v.bank_account),
  owner_name: v.owner_name ?? '',
  owner_email: v.owner_email ?? '',
  owner_phone: v.owner_phone ?? '',
  owner_dob: v.owner_dob ? v.owner_dob.toISOString() : null,
  owner_address: v.owner_address ?? '',
  tags: v.tags ?? [],
  venue_share_pct: v.venue_share_pct ?? 0,
  venue_commission_pct: v.venue_commission_pct ?? 0,
  venue_commission_override: commissionOverride(v.venue_commission_pct, v.venue_commission_zero),
  // null = follow Finance's default (finance/pricingInclusion).
  venue_gst_inclusive: v.venue_gst_inclusive ?? null,
  venue_commission_inclusive: v.venue_commission_inclusive ?? null,
  host_requests_limit_override: v.host_requests_limit_override ?? null,
  settings: toSettingsPub(v.settings),
  setup_progress: venueSetupProgress(v) as VenueSetupProgress | null,
  step_completed: v.step_completed ?? 0,
  status: v.status,
  is_active: v.is_active ?? true,
  reviewer_notes: v.reviewer_notes ?? '',
  submitted_at: v.submitted_at ? v.submitted_at.toISOString() : null,
  approved_at: v.approved_at ? v.approved_at.toISOString() : null,
  rejected_at: v.rejected_at ? v.rejected_at.toISOString() : null,
  created_at: v.created_at?.toISOString?.() ?? '',
  updated_at: v.updated_at?.toISOString?.() ?? '',
});

/**
 * SECURITY: `publicVenues`/`publicVenue` are UNAUTHENTICATED discovery
 * queries. `toPub` above is the same serializer the admin/owner views use, so
 * without this it returns every approved venue's GSTIN, PAN, bank account
 * (account number/IFSC/UPI), owner email/phone/DOB/address, and uploaded
 * verification-document URLs to anyone, signed in or not. This strips all of
 * that — mirroring hostService.redactForPublic, which fixed the identical bug
 * for `publicHosts`.
 *
 * What survives is what the discovery UIs actually render (mWeb/mobile Venues
 * pages): name, type, capacity, amenities, address (city/locality — not the
 * owner's personal address), photos, category, tags. Nothing here is a
 * credential or PII.
 */
const redactForPublic = (v: ReturnType<typeof toPub>) => ({
  ...v,
  ...redactVenueFoodForPublic(v),
  ...redactVenueRentalForPublic(v),
  capacity_items: v.capacity_items.map(redactCapacityItemForPublic),
  documents: [],
  gstin: '',
  tax_profile: null,
  pan: '',
  bank_account: {
    ...v.bank_account,
    account_number: '',
    ifsc_code: '',
    upi_id: '',
    account_holder_name: '',
  },
  owner_email: '',
  owner_phone: '',
  owner_dob: null,
  owner_address: '',
  setup_progress: null,
  reviewer_notes: '',
  venue_share_pct: 0,
  venue_commission_pct: 0,
});

/** Shared allowlists for the table engine (venuesTable / myVenuesTable —
 * DUNCIT TABLE CONTRACT v1). Only defaultSort differs per query. */
const VENUE_TABLE_FIELDS: Omit<TableEntityConfig, 'defaultSort'> = {
  searchFields: ['venue_no', 'venue_name', 'venue_type', 'city', 'locality', 'owner_name', 'owner_email'],
  sortFields: {
    venue_no: 'venue_no',
    venue_name: 'venue_name',
    venue_type: 'venue_type',
    venue_category: 'venue_category.category_name',
    city: 'city',
    locality: 'locality',
    capacity: 'capacity',
    owner_name: 'owner_name',
    status: 'status',
    is_active: 'is_active',
    venue_commission_pct: 'venue_commission_pct',
    submitted_at: 'submitted_at',
    created_at: 'created_at',
    updated_at: 'updated_at',
  },
  filterFields: {
    venue_no: { type: 'string' },
    venue_name: { type: 'string' },
    // Any of the venue's categories — the list, or the legacy single of a venue
    // not yet migrated. Sorting stays on the primary (`venue_category`).
    venue_category: {
      paths: ['venue_categories.category_name', 'venue_category.category_name'],
      type: 'string',
    },
    owner_name: { type: 'string' },
    venue_commission_pct: { type: 'number' },
    status: { type: 'enum' },
    is_active: { type: 'boolean' },
    venue_type: { type: 'string' },
    // The venue's own Super Category ("For You" / "For Your Pet"), which lives
    // on the embedded classification rather than at the root — hence the paths.
    super_category_id: {
      paths: ['venue_categories.super_category_id', 'venue_category.super_category_id'],
      type: 'string',
    },
    city: { type: 'string' },
    locality: { type: 'string' },
    location_id: { type: 'string' },
    capacity: { type: 'number' },
    submitted_at: { type: 'date' },
    created_at: { type: 'date' },
    updated_at: { type: 'date' },
  },
};

/** Admin/onboarding venues list defaults to newest-first (mirrors list()). */
const VENUE_TABLE_CONFIG: TableEntityConfig = {
  ...VENUE_TABLE_FIELDS,
  defaultSort: { created_at: -1 },
};

/** Owner "Your venue registrations" defaults to recently-updated (mirrors listMine()). */
const MY_VENUE_TABLE_CONFIG: TableEntityConfig = {
  ...VENUE_TABLE_FIELDS,
  defaultSort: { updated_at: -1 },
};

const toObjectId = (id?: string | null) =>
  id && Types.ObjectId.isValid(id) ? new Types.ObjectId(id) : null;

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

async function findStep1Location(input: any) {
  if (input.location_id) return LocationModel.findById(input.location_id);

  const city = String(input.city ?? '').trim();
  if (!city) return null;

  const cityRegex = new RegExp(`^${escapeRegex(city)}$`, 'i');
  const query: any = { $or: [{ city: cityRegex }, { location_name: cityRegex }] };
  if (input.state) query.state = new RegExp(`^${escapeRegex(String(input.state).trim())}$`, 'i');
  if (input.country_code) query.country_code = input.country_code;
  return LocationModel.findOne(query);
}

async function getOrCreate(userId: string) {
  const uid = new Types.ObjectId(userId);
  // Only draft/rejected applications are editable. Approved/submitted venues must not be reused for a new registration.
  let v = await VenueModel.findOne({ owner_user_id: uid, status: { $in: ['DRAFT', 'REJECTED'] } })
    .sort({ updated_at: -1, created_at: -1 });
  if (!v) v = await VenueModel.create({ owner_user_id: uid });
  return v;
}

/** Registration mutations may target a specific venue (edit from "Your venue
 * registrations"): it must belong to the caller and still be editable. Without
 * a venue_id we keep the historical "current open draft" behaviour. */
async function resolveEditableVenue(userId: string, venueId?: string | null) {
  if (!venueId) return getOrCreate(userId);
  if (!Types.ObjectId.isValid(venueId)) fail('BAD_USER_INPUT', 'Invalid venue id');
  const v = await VenueModel.findById(venueId);
  if (!v) fail('NOT_FOUND', 'Venue not found');
  if (String(v!.owner_user_id) !== String(userId)) fail('FORBIDDEN', 'Not your venue');
  if (v!.status !== 'DRAFT' && v!.status !== 'REJECTED') {
    fail('BAD_REQUEST', 'This venue application is no longer editable');
  }
  return v!;
}

/** Validates a Super → Category → Sub triple against the shared Category
 * collection (ids exist, levels match, parent chain lines up) and returns the
 * denormalized subdoc. */
async function normalizeVenueCategoryInput(input: any) {
  const ids = [input.super_category_id, input.category_id, input.sub_category_id].map(String);
  if (ids.some((id) => !Types.ObjectId.isValid(id))) {
    fail('BAD_USER_INPUT', 'Venue category selection is invalid');
  }
  const docs = await Promise.all(ids.map((id) => CategoryModel.findById(id)));
  const [superCat, category, subCat] = docs;
  if (superCat?.level !== 'SUPER') fail('BAD_USER_INPUT', 'Select a valid super category');
  if (category?.level !== 'CATEGORY' || String(category.parent_id) !== String(superCat!._id)) {
    fail('BAD_USER_INPUT', 'Select a valid category under the chosen super category');
  }
  if (subCat?.level !== 'SUB' || String(subCat.parent_id) !== String(category!._id)) {
    fail('BAD_USER_INPUT', 'Select a valid sub category under the chosen category');
  }
  return {
    super_category_id: superCat!._id,
    category_id: category!._id,
    sub_category_id: subCat!._id,
    super_category_name: superCat!.name,
    category_name: category!.name,
    sub_category_name: subCat!.name,
  };
}

/**
 * The category list a step-1 payload asks for, or null when it names none (the
 * venue's categories are then left alone).
 *
 * `venue_categories` wins when sent: each entry is validated, duplicates of a
 * sub category are dropped (first kept) and the result is capped. A client that
 * still sends only the single `venue_category` is naming the PRIMARY: if that
 * is the primary the venue already has, its other categories are kept — an
 * older app re-saving step 1 must not silently strip what a newer one added —
 * and if it differs, the venue becomes that one category.
 */
async function resolveVenueCategories(
  input: { venue_categories?: VenueCategoryRef[] | null; venue_category?: VenueCategoryRef | null },
  current: readonly VenueCategoryRef[]
) {
  const sent = dedupeVenueCategories(Array.isArray(input.venue_categories) ? input.venue_categories : []);
  if (sent.length > VENUE_CATEGORY_LIMIT) {
    fail('BAD_USER_INPUT', `A venue can belong to at most ${VENUE_CATEGORY_LIMIT} categories`);
  }
  if (sent.length > 0) return Promise.all(sent.map((entry) => normalizeVenueCategoryInput(entry)));
  if (input.venue_category === undefined || input.venue_category === null) return null;
  const primary = await normalizeVenueCategoryInput(input.venue_category);
  const samePrimary = String(current[0]?.sub_category_id ?? '') === String(primary.sub_category_id);
  return [primary, ...(samePrimary ? current.slice(1).map(pickVenueCategory) : [])];
}

/** One of the venue's chip lists (amenities, facilities, security): the
 * catalogue's options plus up to VENUE_OWN_OPTION_LIMIT entries of the venue's
 * own, each once. Spellings are compared without case, so a typed "wi-fi" is
 * stored as the catalogue's "Wi-Fi". Null when the field was not sent. */
function normalizeOptionList(raw: unknown, allowed: readonly string[]): string[] | null {
  if (!Array.isArray(raw)) return null;
  const catalogue = new Map(allowed.map((option) => [option.toLowerCase(), option]));
  const list = new Map<string, string>();
  for (const item of raw) {
    const text = String(item ?? '').trim();
    const key = text.toLowerCase();
    if (text && !list.has(key)) list.set(key, catalogue.get(key) ?? text);
  }
  const own = [...list.keys()].filter((key) => !catalogue.has(key));
  if (own.length > VENUE_OWN_OPTION_LIMIT) {
    fail('BAD_USER_INPUT', `Add at most ${VENUE_OWN_OPTION_LIMIT} entries of your own to each list`);
  }
  if (own.some((key) => key.length > VENUE_OWN_OPTION_MAX_LENGTH)) {
    fail('BAD_USER_INPUT', `Keep each entry to ${VENUE_OWN_OPTION_MAX_LENGTH} characters or fewer`);
  }
  return [...list.values()];
}

/** What `updateVenueSetup` takes: the venue's type, spaces, amenities and food. */
export interface VenueSetupInput extends VenueFoodInput {
  venue_type?: string | null;
  capacity_items?: unknown[] | null;
  amenities?: unknown[] | null;
  facilities?: unknown[] | null;
  security?: unknown[] | null;
  gstin?: string | null;
  tax_profile?: VenueTaxProfileInput | null;
}

/** The venue's spaces as sent: checked, its tables put on the floor plan, and the total kept in step. */
async function applySpaces(v: Pick<IVenue, '_id' | 'capacity' | 'capacity_items'>, raw: unknown) {
  const items = normalizeCapacityItems(raw, v.capacity_items);
  if (items === null) return;
  if (items.length === 0) fail('BAD_USER_INPUT', 'Keep at least one capacity entry');
  v.capacity_items = await linkTableSpaces(v._id, items, v.capacity_items);
  v.capacity = totalCapacity(items);
}

/** The type and capacity of a venue its owner sets up from Venue Options. The
 * type is fixed once the venue is approved (it decides how Duncit reviewed it) —
 * but a venue approved before one was picked may still set it, once. */
async function applySetupTypeAndCapacity(
  v: Pick<IVenue, '_id' | 'status' | 'venue_type' | 'capacity' | 'capacity_items'>,
  input: VenueSetupInput,
) {
  if (input.venue_type !== undefined && input.venue_type !== null) {
    const type = String(input.venue_type).trim();
    if (!(VENUE_TYPES as readonly string[]).includes(type)) fail('BAD_USER_INPUT', 'Select a venue type');
    if (v.status === 'APPROVED' && v.venue_type && type !== v.venue_type) {
      fail('FORBIDDEN', 'The venue type cannot be changed after approval — ask Duncit support to change it');
    }
    v.venue_type = type;
  }
  await applySpaces(v, input.capacity_items);
}

/** The words a refused approval names each missing field by. */
const APPROVAL_FIELD_NAMES: Partial<Record<VenueSetupField, string>> = {
  CITY: 'city',
  CATEGORY: 'category',
  VENUE_TYPE: 'venue type',
  CAPACITY: 'capacity',
};

/** Refuses to approve a venue nobody could find or size a booking for, naming what to fill first. */
function assertReadyToApprove(v: IVenue) {
  const missing = missingToApprove(v);
  if (missing.length === 0) return;
  const names = missing.map((field) => APPROVAL_FIELD_NAMES[field]).join(', ');
  throw new GraphQLError(`This venue cannot be approved yet. Fill first: ${names}`, {
    extensions: { code: 'BAD_USER_INPUT', reason: 'VENUE_SETUP_INCOMPLETE', missing },
  });
}

/** Normalizes a full step-1 payload (location + capacity list + categories) into
 * a patch shared by owner submit and admin create/update. `current` is the
 * category list and `spaces` the spaces of the venue being edited (none on create). */
async function buildStep1Patch(input: any, current: readonly VenueCategoryRef[] = [], spaces: readonly IVenueCapacityItem[] = []): Promise<any> {
  const patch: any = await normalizeStep1Location(input);
  // Type and capacity are set up from Venue Options now: a registration save
  // that leaves them out keeps what is stored.
  if (patch.venue_type === undefined || patch.venue_type === null) delete patch.venue_type;
  if (patch.capacity === undefined || patch.capacity === null) delete patch.capacity;
  // Food is validated against the venue it lands on (buildVenueFoodPatch), never spread on raw.
  for (const key of VENUE_FOOD_INPUT_KEYS) delete patch[key];
  for (const key of VENUE_RENTAL_INPUT_KEYS) delete patch[key];
  // Videos are checked (YouTube or an uploaded clip) — never spread on raw. Left out = kept.
  delete patch.videos;
  if (Array.isArray(input.videos)) patch.videos = normalizeVenueVideos(input.videos);
  const capacityItems = normalizeCapacityItems(input.capacity_items, spaces);
  if (capacityItems === null) {
    delete patch.capacity_items;
  } else {
    patch.capacity_items = capacityItems;
    // The scalar stays the source of truth for existing consumers — keep it
    // in lock-step with the itemised list whenever one is supplied.
    if (capacityItems.length > 0) {
      patch.capacity = totalCapacity(capacityItems);
    }
  }
  // Never spread on raw: the list and its mirror are written together or not at all.
  delete patch.venue_category;
  delete patch.venue_categories;
  const categories = await resolveVenueCategories(input, current);
  if (categories) {
    patch.venue_categories = categories;
    patch.venue_category = categories[0];
  }
  return patch;
}

/** Everything step 1 changes on a venue that exists, with its table spaces put on the floor plan once the rest is checked. */
async function step1Patch(v: IVenue, input: any) {
  const patch = {
    ...(await buildStep1Patch(input, venueCategoriesOf(v), v.capacity_items)),
    ...(await buildVenueFoodPatch(input, v)),
    ...(await buildVenueRentalPatch(input, v, normalizeVenueCategoryInput)),
  };
  if (patch.capacity_items) patch.capacity_items = await linkTableSpaces(v._id, patch.capacity_items, v.capacity_items);
  return patch;
}

async function findCurrentUserVenue(userId: string) {
  const uid = new Types.ObjectId(userId);
  const activeApplication = await VenueModel.findOne({
    owner_user_id: uid,
    status: { $in: ['DRAFT', 'REJECTED', 'SUBMITTED'] },
  }).sort({ updated_at: -1, created_at: -1 });

  if (activeApplication) return activeApplication;
  return VenueModel.findOne({ owner_user_id: uid }).sort({ updated_at: -1, created_at: -1 });
}

async function normalizeStep1Location(input: any) {
  const next = { ...input };
  const location = await findStep1Location(next);
  if (!location) {
    throw new GraphQLError('Selected location was not found', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  const locality = String(next.locality ?? '').trim();
  const zones = location.location_zones ?? [];
  const zone = locality
    ? zones.find((item) => item.zone_name === locality || item.zone_code === locality)
    : null;

  if (zones.length > 0 && !locality) {
    throw new GraphQLError('Select a locality for this city', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  if (locality && !zone) {
    throw new GraphQLError('Selected locality is not available for this city', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }

  return {
    ...next,
    location_id: location._id,
    country: location.country ?? 'India',
    country_code: location.country_code ?? 'IN',
    state: location.state ?? '',
    state_code: location.state_code ?? '',
    city: location.city || location.location_name,
    locality: zone?.zone_name || locality || location.location_name || location.city,
    postal_code: zone?.pincode || location.location_pincode,
  };
}

async function assignApprovedVenueRole(userId: Types.ObjectId) {
  const { userService } = await import('@modules/access/user/user.service');
  const u: any = await UserModel.findById(userId).select('metadata.role_keys');
  const current = new Set<string>((u?.metadata?.role_keys ?? []) as string[]);
  current.add('USER');
  current.add('VENUE_OWNER');
  await userService.assignRoles(String(userId), Array.from(current));
}

/** The owner's own account, with only the fields a WhatsApp send reads: the
 * number lives on the user, never on the venue document. */
const waRecipient = (userId: Types.ObjectId) =>
  UserModel.findById(userId).select('auth.phone communication.whatsapp').lean();

/** Strip a single role from a user (used on hard-delete when they have no
 * remaining entity of that kind). No-op if the user is gone or never held it. */
async function removeUserRole(userId: Types.ObjectId, role: string) {
  const u: any = await UserModel.findById(userId).select('metadata.role_keys');
  const roles = (u?.metadata?.role_keys ?? []) as string[];
  if (!u || !roles.includes(role)) return;
  const { userService } = await import('@modules/access/user/user.service');
  await userService.assignRoles(String(userId), roles.filter((r) => r !== role));
}

/** Mongo query for the venues that auto-match a club, or null when the club has
 * no location (nothing can match yet). A venue matches when it is APPROVED +
 * active, sits in the club's location, and — when the club has them — ANY ONE of
 * its categories carries the club's Super category and Sub category (the club's
 * `category_id` holds the sub level). */
function buildClubMatchQuery(criteria: {
  location_id?: string | null;
  locality?: string | null;
  super_category_id?: string | null;
  category_id?: string | null;
}): Record<string, unknown> | null {
  const { location_id, locality, super_category_id, category_id } = criteria;
  if (!location_id || !Types.ObjectId.isValid(location_id)) return null;
  const q: Record<string, unknown> = {
    status: 'APPROVED',
    is_active: true,
    location_id: new Types.ObjectId(location_id),
  };
  // Match by LOCALITY when the club has one — a club scoped to a locality only
  // links venues in that same locality (not the whole city). Legacy clubs with
  // no locality fall back to city-level matching.
  const trimmedLocality = (locality ?? '').trim();
  if (trimmedLocality) q.locality = trimmedLocality;
  return {
    ...q,
    ...venueCategoryMatch({
      super_category_id: toObjectId(super_category_id),
      sub_category_id: toObjectId(category_id),
    }),
  };
}

/** Applies the whitelisted owner-editable fields of an APPROVED venue in place.
 * Documents are append-only: existing entries are never replaced or removed. */
function applyApprovedVenueInput(v: any, input: any, isAdmin: boolean, actorId: string) {
  if (input.description !== undefined) v.description = String(input.description ?? '').slice(0, 2000);
  if (input.cover_image_url !== undefined) v.cover_image_url = String(input.cover_image_url ?? '');
  if (input.gallery !== undefined) {
    v.gallery = (input.gallery as unknown[]).map(String).filter(Boolean);
  }
  if (Array.isArray(input.videos)) v.videos = normalizeVenueVideos(input.videos);
  if (input.add_documents !== undefined) {
    const added = (input.add_documents as any[])
      .filter((d) => d?.type && d?.url)
      .map((d) => ({ type: String(d.type).trim(), url: String(d.url).trim(), uploaded_at: new Date() }));
    v.documents = [...(v.documents ?? []), ...added] as any;
  }
  if (input.owner_name !== undefined) v.owner_name = String(input.owner_name ?? '').trim();
  if (input.owner_phone !== undefined) v.owner_phone = String(input.owner_phone ?? '').trim();
  if (input.owner_dob !== undefined) v.owner_dob = input.owner_dob ? new Date(input.owner_dob) : null;
  if (input.owner_address !== undefined) v.owner_address = String(input.owner_address ?? '');
  applyGstin(v, input.gstin, isAdmin);
  applyVenueTaxProfile(v, input.tax_profile, actorId);
}

/**
 * The owner may give an approved venue its GST number ONCE — it prints on every
 * food invoice, so after that only a Venues console editor changes it (here, or
 * through `adminUpdate`). Re-sending the saved number is a no-op and an empty
 * one is ignored, so a form that always sends the field never trips the lock.
 */
function applyGstin(v: { gstin?: string | null }, raw: unknown, isAdmin: boolean) {
  const gstin = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (!gstin) return;
  if (!VENUE_GSTIN_PATTERN.test(gstin)) fail('BAD_USER_INPUT', 'Enter a valid 15-character GSTIN');
  const saved = String(v.gstin ?? '').trim().toUpperCase();
  if (!isAdmin && saved && saved !== gstin) {
    fail('FORBIDDEN', 'The GST number cannot be changed once saved — ask Duncit support to change it');
  }
  v.gstin = gstin;
}

/** A Venues console editor's GSTIN: checked like every other save, and a blank one still clears it. */
function applyAdminGstin(v: { gstin?: string | null }, raw: unknown) {
  if (typeof raw === 'string' && raw.trim()) applyGstin(v, raw, true);
  else v.gstin = '';
}

/** Applies an admin status transition and its timestamp side-effects. */
function applyAdminStatus(v: any, status: string) {
  if (status === 'APPROVED' && v.status !== 'APPROVED') assertReadyToApprove(v);
  v.status = status as any;
  if (status === 'APPROVED' && !v.approved_at) v.approved_at = new Date();
  if (status === 'SUBMITTED' && !v.submitted_at) v.submitted_at = new Date();
  if (status !== 'REJECTED') v.rejected_at = null;
}

export const venueService = {
  registrationConfig() {
    return {
      venue_types: VENUE_TYPES,
      doc_types: VENUE_DOC_TYPES,
      gstin_doc_type: VENUE_GSTIN_DOC_TYPE,
      pan_doc_type: VENUE_PAN_DOC_TYPE,
      capacity_item_limit: VENUE_CAPACITY_ITEM_LIMIT,
      ...venueSpaceConfig(),
      category_limit: VENUE_CATEGORY_LIMIT,
      amenities: VENUE_AMENITIES,
      facilities: VENUE_FACILITIES,
      security: VENUE_SECURITY,
      own_option_limit: VENUE_OWN_OPTION_LIMIT,
      own_option_max_length: VENUE_OWN_OPTION_MAX_LENGTH,
      ...venueFoodConfig(),
      ...venueRentalConfig(),
    };
  },
  async getMine(userId: string, venueId?: string | null) {
    if (venueId) {
      if (!Types.ObjectId.isValid(venueId)) fail('BAD_USER_INPUT', 'Invalid venue id');
      const v = await VenueModel.findById(venueId);
      if (!v || String(v.owner_user_id) !== String(userId)) return null;
      return toPub(v);
    }
    const v = await findCurrentUserVenue(userId);
    return v ? toPub(v) : null;
  },
  async listMine(userId: string) {
    const uid = new Types.ObjectId(userId);
    const docs = await VenueModel.find({ owner_user_id: uid }).sort({ updated_at: -1, created_at: -1 }).limit(200);
    return docs.map(toPub);
  },
  async list(filter?: { status?: string; activeOnly?: boolean }) {
    const q: any = {};
    if (filter?.status) q.status = filter.status;
    // Customer-facing surfaces (publicVenues, developer API) pass activeOnly so
    // deactivated venues disappear; admin/onboarding lists keep showing them.
    if (filter?.activeOnly) q.is_active = { $ne: false };
    const docs = await VenueModel.find(q).sort({ created_at: -1 });
    return docs.map(toPub);
  },
  /** Consumer Venues page: APPROVED + active venues, optionally scoped to the
   * user's selected location, with server-side text search (the client
   * debounces) and a Super→Cat→Sub category filter. */
  async publicList(criteria?: {
    location_id?: string | null;
    search?: string | null;
    super_category_id?: string | null;
    category_id?: string | null;
    sub_category_id?: string | null;
  }) {
    const q: any = { status: 'APPROVED', is_active: { $ne: false } };
    if (criteria?.location_id && Types.ObjectId.isValid(criteria.location_id)) {
      q.location_id = new Types.ObjectId(criteria.location_id);
    }
    // The levels are matched on ONE of the venue's categories, whichever it is.
    Object.assign(
      q,
      venueCategoryMatch({
        super_category_id: toObjectId(criteria?.super_category_id),
        category_id: toObjectId(criteria?.category_id),
        sub_category_id: toObjectId(criteria?.sub_category_id),
      })
    );
    const search = (criteria?.search ?? '').trim();
    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      // `$and`, not `$or`: the category match above may already hold the `$or`.
      q.$and = [{ $or: [{ venue_name: rx }, { venue_type: rx }, { city: rx }, { locality: rx }] }];
    }
    const docs = await VenueModel.find(q).sort({ created_at: -1 }).limit(200);
    return docs.map((d) => redactForPublic(toPub(d)));
  },
  /** Public single-venue detail — only an APPROVED, active venue is visible.
   * (The admin getById would leak drafts/rejected venues.) */
  async getPublicById(venueId: string) {
    if (!Types.ObjectId.isValid(venueId)) return null;
    const v = await VenueModel.findById(venueId);
    if (!v) return null;
    if (v.status !== 'APPROVED' || v.is_active === false) return null;
    return redactForPublic(toPub(v));
  },
  /** Server-side table page (search/filter/sort/paginate) for the admin/
   * onboarding venuesTable query — same rows as list(). */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IVenue>(
      VenueModel,
      {},
      input,
      VENUE_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },
  /** Owner-scoped table page for myVenuesTable. The baseFilter pins
   * owner_user_id ($and-merged by runTableQuery), so client-supplied filters
   * can never widen the scope to another owner's venues. */
  async tableMine(userId: string, input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IVenue>(
      VenueModel,
      { owner_user_id: new Types.ObjectId(userId) },
      input,
      MY_VENUE_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },
  /** APPROVED, active venues that match a club: same location, and the club's
   * Super + Sub category (when set). This is the single source of truth for the
   * club↔venue link — admin count, Club.matched_venues, and pod enforcement all
   * go through here. Returns [] when the club has no location yet. */
  async findMatchingForClub(criteria: {
    location_id?: string | null;
    locality?: string | null;
    super_category_id?: string | null;
    category_id?: string | null;
  }) {
    const q = buildClubMatchQuery(criteria);
    if (!q) return [];
    const docs = await VenueModel.find(q).sort({ venue_name: 1 });
    return docs.map(toPub);
  },
  async countMatchingForClub(criteria: {
    location_id?: string | null;
    locality?: string | null;
    super_category_id?: string | null;
    category_id?: string | null;
  }) {
    const q = buildClubMatchQuery(criteria);
    if (!q) return 0;
    return VenueModel.countDocuments(q);
  },
  /** Ids only, for counts that hang off the matched venues (open slots). */
  async matchingIdsForClub(criteria: {
    location_id?: string | null;
    locality?: string | null;
    super_category_id?: string | null;
    category_id?: string | null;
  }): Promise<string[]> {
    const q = buildClubMatchQuery(criteria);
    if (!q) return [];
    const docs = await VenueModel.find(q).select('_id').lean();
    return docs.map((doc) => String(doc._id));
  },
  async getById(id: string) {
    const v = await VenueModel.findById(id);
    return v ? toPub(v) : null;
  },
  async submitStep1(userId: string, input: any, venueId?: string | null) {
    const v = await resolveEditableVenue(userId, venueId);
    Object.assign(v, await step1Patch(v, input));
    if (v.step_completed < 1) v.step_completed = 1;
    if (v.status === 'REJECTED') v.status = 'DRAFT';
    await v.save();
    return toPub(v);
  },
  async submitStep2(userId: string, input: any, venueId?: string | null) {
    const v = await resolveEditableVenue(userId, venueId);
    if (v.step_completed < 1) {
      throw new GraphQLError('Complete venue details first', { extensions: { code: 'BAD_REQUEST' } });
    }
    v.documents = (input.documents || [])
      .filter((d: any) => d?.type && d?.url)
      .map((d: any) => ({
        type: String(d.type).trim(),
        url: String(d.url).trim(),
        uploaded_at: new Date(),
      }));
    if (input.gstin !== undefined) v.gstin = venueGstinInput(input.gstin);
    applyVenueTaxProfile(v, input.tax_profile, userId);
    if (input.pan !== undefined) v.pan = input.pan;
    if (v.step_completed < 2) v.step_completed = 2;
    await v.save();
    return toPub(v);
  },
  async submitStep3(userId: string, input: any, venueId?: string | null) {
    const v = await resolveEditableVenue(userId, venueId);
    if (v.step_completed < 2) {
      throw new GraphQLError('Complete documentation step first', { extensions: { code: 'BAD_REQUEST' } });
    }
    v.owner_name = input.owner_name;
    v.owner_email = input.owner_email;
    v.owner_phone = input.owner_phone;
    if (input.owner_dob) v.owner_dob = new Date(input.owner_dob);
    if (input.owner_address !== undefined) v.owner_address = input.owner_address;
    // A plain copy: the subdocument itself is replaced by the write below.
    const previousBank = normalizeBankAccountInput(v.bank_account ?? {});
    if (input.bank_account !== undefined) v.bank_account = validatedBankAccountInput(input.bank_account, previousBank) as any;
    if (v.step_completed < 3) v.step_completed = 3;
    await v.save();
    if (v.status === 'APPROVED' && bankAccountChanged(previousBank, v.bank_account)) {
      await alertBankAccountChanged({
        audience: 'VENUE',
        recordId: v.id,
        userId: v.owner_user_id,
        name: v.owner_name ?? '',
        email: v.owner_email ?? '',
        account: v.bank_account,
      });
    }
    return toPub(v);
  },
  async submitFinal(userId: string, venueId?: string | null) {
    const v = await resolveEditableVenue(userId, venueId);
    if (v.step_completed < 3) {
      throw new GraphQLError('Complete all steps first', { extensions: { code: 'BAD_REQUEST' } });
    }
    v.step_completed = 4;
    v.status = 'SUBMITTED';
    v.submitted_at = new Date();
    await v.save();
    return toPub(v);
  },
  /** The owner sets up the parts of their venue that live in Venue Options —
   * type, capacity, amenities and food settings — at ANY status, so a venue can
   * be made ready while it is a draft or under review. The menu itself stays
   * on Food > Menu (updateApprovedVenue). */
  async updateSetup(userId: string, venueId: string, input: VenueSetupInput) {
    if (!Types.ObjectId.isValid(venueId)) fail('BAD_USER_INPUT', 'Invalid venue id');
    const v = await VenueModel.findById(venueId);
    if (!v) return fail('NOT_FOUND', 'Venue not found');
    if (String(v.owner_user_id) !== String(userId)) fail('FORBIDDEN', 'Not your venue');
    // The GST number, amenities and food are checked before a table is added to the floor plan.
    const lists = [
      ['amenities', VENUE_AMENITIES],
      ['facilities', VENUE_FACILITIES],
      ['security', VENUE_SECURITY],
    ] as const;
    for (const [field, allowed] of lists) {
      const list = normalizeOptionList(input[field], allowed);
      if (list) v.set(field, list);
    }
    applyGstin(v, input.gstin, false);
    applyVenueTaxProfile(v, input.tax_profile, userId);
    Object.assign(v, await buildVenueFoodPatch(input, v));
    await applySetupTypeAndCapacity(v, input);
    await v.save();
    return toPub(v);
  },
  /** Owner edit of an APPROVED venue — only the whitelisted fields change.
   * Documents are append-only: existing entries are never replaced or removed.
   * A Venues console editor (`isAdmin`) may make the same edit on any venue,
   * and change a saved GST number; the food rules still check the owner's
   * Razorpay account, which only the owner ever links. */
  async updateApproved(userId: string, venueId: string, input: any, isAdmin = false) {
    if (!Types.ObjectId.isValid(venueId)) fail('BAD_USER_INPUT', 'Invalid venue id');
    const v = await VenueModel.findById(venueId);
    if (!v) return fail('NOT_FOUND', 'Venue not found');
    if (!isAdmin && String(v.owner_user_id) !== String(userId)) fail('FORBIDDEN', 'Not your venue');
    if (v.status !== 'APPROVED') {
      fail('BAD_REQUEST', 'Only approved venues can be edited here');
    }
    applyApprovedVenueInput(v, input, isAdmin, userId);
    Object.assign(
      v,
      await buildVenueFoodPatch(input, v),
      await buildVenueRentalPatch(input, v, normalizeVenueCategoryInput)
    );
    await applySpaces(v, input.capacity_items);
    await v.save();
    return toPub(v);
  },

  async approve(id: string, notes?: string, tags?: string[]) {
    const v = await VenueModel.findById(id);
    if (!v) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
    // Re-approving an approved venue is how an admin edits notes and tags, so it
    // stays allowed — but the "your venue is on Duncit" message only goes out on
    // the transition. It carries no entity, so nothing downstream can spot the
    // duplicate.
    const wasApproved = v.status === 'APPROVED';
    if (!wasApproved) assertReadyToApprove(v);
    v.status = 'APPROVED';
    v.approved_at = new Date();
    v.reviewer_notes = notes ?? v.reviewer_notes;
    if (tags) v.tags = tags.map((tag) => tag.trim()).filter(Boolean);
    await v.save();
    await assignApprovedVenueRole(v.owner_user_id);
    if (!wasApproved) {
      // THIS is where the venue is onboarded — the interview only drafted the
      // record — so `venue-onboarding-approved` goes out here rather than on the
      // meeting decision. Sequential (notifyEach) because both messages reach
      // the same person and AiSensy rate-limits the campaign API.
      const { partnersUrl } = await getUrlConfigs();
      const recipient = await waRecipient(v.owner_user_id);
      const email = v.owner_email ?? '';
      await notifyEach([
        {
          event: 'VENUE_ONBOARDING_APPROVED',
          entityId: transitionEntityId(v.id, v.approved_at),
          user: recipient,
          name: v.owner_name,
          // The template's second value is the partner-portal login address,
          // which is the same address this email is going to.
          params: [v.owner_name, email],
          email,
          vars: { portal_url: partnersUrl },
        },
        {
          event: 'VENUE_NEW_REQUESTED',
          entityId: transitionEntityId(v.id, v.approved_at),
          user: recipient,
          name: v.owner_name,
          // Every sub category the venue was approved for, primary first.
          params: [
            v.owner_name,
            v.venue_name,
            venueCategoriesOf(v)
              .map((category) => category.sub_category_name)
              .filter(Boolean)
              .join(', '),
          ],
          email,
        },
      ]);
    }
    return toPub(v);
  },
  async reject(id: string, notes: string) {
    const v = await VenueModel.findById(id);
    if (!v) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
    // Re-rejecting is how an admin edits the note, so the owner is only told
    // on the transition — as host and brand rejections already were.
    const wasRejected = v.status === 'REJECTED';
    v.status = 'REJECTED';
    v.rejected_at = new Date();
    v.reviewer_notes = notes;
    await v.save();
    const reason = notes?.trim() ?? '';
    if (!wasRejected && reason) {
      await notifyEach([
        {
          event: 'VENUE_ONBOARDING_REJECTED',
          entityId: transitionEntityId(v.id, v.rejected_at),
          user: await waRecipient(v.owner_user_id),
          name: v.owner_name,
          params: [v.owner_name, reason],
          email: v.owner_email ?? '',
        },
      ]);
    }
    return toPub(v);
  },
  async adminCreate(opts: {
    ownerUserId: string;
    step1: any;
    step2: any;
    step3: any;
    submit?: boolean;
    actorId?: string | null;
  }) {
    // Always insert a brand-new venue. An admin may register multiple
    // venues for the same owner (one user can run several cafes), so we
    // must not look up and overwrite a pre-existing venue document here.
    // Doing so silently replaced one of the owner's existing venues — that
    // was the bug that made "other cafes disappear" after create-on-behalf.
    if (!opts.ownerUserId || !Types.ObjectId.isValid(opts.ownerUserId)) {
      throw new GraphQLError('Valid owner_user_id is required', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    const normalized = await buildStep1Patch(opts.step1);
    const ownerUserId = new Types.ObjectId(opts.ownerUserId);
    const food = await buildVenueFoodPatch(opts.step1, { owner_user_id: ownerUserId });
    const rentals = await buildVenueRentalPatch(opts.step1, {}, normalizeVenueCategoryInput);
    const documents = (opts.step2.documents || [])
      .filter((d: any) => d?.type && d?.url)
      .map((d: any) => ({
        type: String(d.type).trim(),
        url: String(d.url).trim(),
        uploaded_at: new Date(),
      }));
    // Checked before the venue is written, so a refused declaration leaves no half-made venue.
    const tax: { gstin: string; tax_profile: IVenueTaxProfile | null } = {
      gstin: venueGstinInput(opts.step2.gstin),
      tax_profile: null,
    };
    applyVenueTaxProfile(tax, opts.step2.tax_profile, opts.actorId ?? null);
    const v = await VenueModel.create({
      owner_user_id: ownerUserId,
      ...normalized,
      ...food,
      ...rentals,
      documents,
      gstin: tax.gstin,
      tax_profile: tax.tax_profile,
      pan: opts.step2.pan ?? '',
      bank_account: validatedBankAccountInput(opts.step3.bank_account),
      owner_name: opts.step3.owner_name,
      owner_email: opts.step3.owner_email,
      owner_phone: opts.step3.owner_phone,
      owner_dob: opts.step3.owner_dob ? new Date(opts.step3.owner_dob) : null,
      owner_address: opts.step3.owner_address ?? '',
      tags: Array.isArray(opts.step1.tags) ? opts.step1.tags : [],
      step_completed: opts.submit ? 4 : 3,
      status: opts.submit ? 'SUBMITTED' : 'DRAFT',
      submitted_at: opts.submit ? new Date() : null,
    });
    if (normalized.capacity_items) {
      v.capacity_items = await linkTableSpaces(v._id, normalized.capacity_items);
      await v.save();
    }
    return toPub(v);
  },
  async adminUpdate(id: string, opts: { step1: any; step2: any; step3: any; status?: string; actorId?: string | null }) {
    const v = await VenueModel.findById(id);
    if (!v) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
    Object.assign(v, await step1Patch(v, opts.step1));
    v.documents = (opts.step2.documents || [])
      .filter((d: any) => d?.type && d?.url)
      .map((d: any) => ({ type: String(d.type).trim(), url: String(d.url).trim(), uploaded_at: new Date() }));
    if (opts.step2.gstin !== undefined) applyAdminGstin(v, opts.step2.gstin);
    applyVenueTaxProfile(v, opts.step2.tax_profile, opts.actorId ?? null);
    if (opts.step2.pan !== undefined) v.pan = opts.step2.pan;
    if (opts.step3.bank_account !== undefined) v.bank_account = validatedBankAccountInput(opts.step3.bank_account, v.bank_account) as any;
    v.owner_name = opts.step3.owner_name;
    v.owner_email = opts.step3.owner_email;
    v.owner_phone = opts.step3.owner_phone;
    v.owner_dob = opts.step3.owner_dob ? new Date(opts.step3.owner_dob) : null;
    if (opts.step3.owner_address !== undefined) v.owner_address = opts.step3.owner_address;
    if (opts.step1.tags !== undefined) v.tags = opts.step1.tags;
    v.step_completed = Math.max(v.step_completed ?? 0, 3);
    if (opts.status) applyAdminStatus(v, opts.status);
    await v.save();
    if (opts.status === 'APPROVED') await assignApprovedVenueRole(v.owner_user_id);
    return toPub(v);
  },

  /** Admin-set cap on the venue's monthly host Pod Requests; null falls back to the default of 10. */
  async setHostRequestLimit(venueId: string, limit: number | null) {
    if (limit !== null && (!Number.isInteger(limit) || limit < 0 || limit > 1000)) {
      throw new GraphQLError('The limit must be a whole number from 0 to 1000', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const v = await VenueModel.findByIdAndUpdate(venueId, { $set: { host_requests_limit_override: limit } }, { new: true });
    if (!v) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
    return toPub(v);
  },

  /**
   * The venue's venue-offer pricing switches (finance/pricingInclusion): does a
   * price offered for it already include its GST / Duncit's commission? Each
   * field sent is written — true, false, or null to follow Finance's default;
   * one left out is unchanged. Set by the staff who set its deductions. Prices
   * already offered or agreed keep the switches they were priced with.
   */
  async setPricingInclusion(venueId: string, input: unknown) {
    if (!Types.ObjectId.isValid(venueId)) {
      throw new GraphQLError('Invalid venue', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const v = await VenueModel.findByIdAndUpdate(venueId, { $set: inclusionPatch(input) }, { new: true });
    if (!v) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
    return toPub(v);
  },

  async setDeductions(venueId: string, sharePct: number, commissionPct?: number | null, exact?: boolean | null) {
    const share = Number(sharePct);
    const commission = commissionPct == null ? commissionPct : Number(commissionPct);
    const valid = (n: number) => Number.isFinite(n) && n >= 0 && n <= 100;
    if (!valid(share) || (commission != null && !valid(commission))) {
      throw new GraphQLError('Venue share and commission must be between 0 and 100', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    const v = await VenueModel.findByIdAndUpdate(
      venueId,
      {
        $set: {
          venue_share_pct: share,
          ...commissionSet('venue_commission_pct', 'venue_commission_zero', commissionWrite(commission, exact)),
        },
      },
      { new: true }
    );
    if (!v) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
    return toPub(v);
  },

  /**
   * The Onboarding reviewer sets this venue's auto-cancel window and the refund
   * every enrolled attendee gets when it fires.
   *
   * Written with two dotted `$set`s rather than a whole-policy save: the venue
   * owner edits `reschedule_only` and the charge bands from the Partners console
   * on the same subdocument, and replacing `settings.cancellation` here would
   * quietly drop whatever they had last saved.
   */
  async setCancellationTrigger(venueId: string, triggerHours: number, refundTiers: unknown[]) {
    if (!Types.ObjectId.isValid(venueId)) fail('BAD_USER_INPUT', 'Invalid venue id');
    const hours = Number(triggerHours);
    if (!Number.isInteger(hours) || hours < 0 || hours > 8760) {
      fail('BAD_USER_INPUT', 'Cancellation trigger must be a whole number of hours between 0 and 8760');
    }
    const tiers = normalizeRefundTiers(refundTiers ?? []);
    const v = await VenueModel.findByIdAndUpdate(
      venueId,
      {
        $set: {
          'settings.cancellation.trigger_hours': hours,
          'settings.cancellation.refund_tiers': tiers,
        },
      },
      { new: true }
    );
    if (!v) return fail('NOT_FOUND', 'Venue not found');
    return toPub(v);
  },

  /** Owner (or admin) updates operating hours / weekly-off / holidays / rules.
   * Drives the Recurring Availability generator + validation.
   *
   * `canSetAutoCancel` is whether the caller may move the auto-cancel trigger
   * and refund ladder — the same people `setVenueCancellationTrigger` admits.
   * Anyone else may still send them (the Venues console's one Save always
   * does), but only unchanged. */
  async updateSettings(userId: string, isAdmin: boolean, venueId: string, input: any, canSetAutoCancel = false) {
    if (!Types.ObjectId.isValid(venueId)) fail('BAD_USER_INPUT', 'Invalid venue id');
    const v = await VenueModel.findById(venueId);
    if (!v) return fail('NOT_FOUND', 'Venue not found');
    if (!isAdmin && String(v.owner_user_id) !== String(userId)) {
      fail('FORBIDDEN', 'Not your venue');
    }
    const next = normalizeSettingsInput(v.settings, input);
    if (!canSetAutoCancel && autoCancelTermsChanged(toCancellationPub(v.settings.cancellation), next.cancellation)) {
      fail('FORBIDDEN', 'Only Onboarding or Finance can change the auto-cancel window and refund ladder');
    }
    // `set(path, value)` bridges the pub-shaped normalized settings back onto the
    // Mongoose subdoc (it casts string ids → ObjectId on save) without a type
    // assertion — the plain `v.settings = … as IVenueSettings` tripped Sonar S4325.
    v.set('settings', next);
    v.markModified('settings');
    await v.save();
    // Don't make the owner wait for the daily sweep: top up straight away when
    // auto-extend is on. Best-effort — the scheduled job is the fallback.
    if (v.settings.auto_extend?.enabled) {
      const venueDocId = String(v._id);
      import('@modules/venues/autoExtend/autoExtend.service')
        .then(({ autoExtendService }) => autoExtendService.runForVenue(venueDocId))
        .catch(() => undefined);
    }
    return toPub(v);
  },

  async setActive(venueId: string, active: boolean) {
    const v = await VenueModel.findById(venueId);
    if (!v) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
    // Nothing changed, so nobody is told: an account message carries no entity
    // for the WhatsApp duplicate index to key on, and pressing Deactivate twice
    // would otherwise be two billed messages and two emails.
    if (v.is_active === active) return toPub(v);
    v.is_active = active;
    await v.save();

    // Sent whether or not there is an address: sendEmail records a FAILED row
    // for an empty recipient, so a status change nobody was told about is
    // visible in Emails > Logs instead of leaving no trace at all.
    const slug = active ? 'venue-activated' : 'venue-deactivated';
    try {
      await sendEmail({
        to: v.owner_email ?? '',
        subject: active ? 'Your venue is now active' : 'Your venue has been deactivated',
        template: slug,
        category: 'transactional',
        vars: {
          owner_name: v.owner_name ?? '',
          venue_name: v.venue_name ?? '',
          status: active ? 'active' : 'deactivated',
        },
      });
    } catch (err) {
      logs.server.warn('venue', 'setActive', {
        error: err,
        slug,
        venue_id: String(v._id),
        msg: 'venue status-change email failed',
      });
    }

    await whatsappService.send({
      event: active ? 'VENUE_ACCOUNT_REACTIVATED' : 'VENUE_ACCOUNT_SUSPENDED',
      entityId: transitionEntityId(v.id),
      user: await waRecipient(v.owner_user_id),
      name: v.owner_name,
      params: [v.owner_name],
    });

    return toPub(v);
  },

  /** Developer hard-delete: permanently removes a venue and its owned slot data
   * everywhere. BLOCKS when the venue still has live dependents (non-deleted
   * pods or booked/pending slots) so no active booking is ever orphaned. */
  async deleteVenue(venueId: string) {
    if (!Types.ObjectId.isValid(venueId)) fail('BAD_USER_INPUT', 'Invalid venue id');
    const venueOid = new Types.ObjectId(venueId);
    const venue = await VenueModel.findById(venueOid);
    if (!venue) fail('NOT_FOUND', 'Venue not found');

    const podCount = await PodModel.countDocuments({ venue_id: venueOid, deleted_at: null });
    const bookedSlots = await VenueSlotModel.countDocuments({
      venue_id: venueOid,
      $or: [{ status: { $in: ['BOOKED', 'PENDING'] } }, { booked_by_api_key_id: { $ne: null } }],
    });
    if (podCount > 0 || bookedSlots > 0) {
      const parts: string[] = [];
      if (podCount > 0) parts.push(`${podCount} pod(s)`);
      if (bookedSlots > 0) parts.push(`${bookedSlots} booked slot(s)`);
      fail(
        'BAD_REQUEST',
        `This venue still has ${parts.join(' and ')} attached. Remove or reassign them before deleting.`
      );
    }

    // No live dependents — remove the venue and its owned (unbooked) slot data.
    await VenueSlotModel.deleteMany({ venue_id: venueOid });
    await SlotTemplateModel.deleteMany({ venue_id: venueOid });
    await VenueModel.deleteOne({ _id: venueOid });

    // Drop the owner's VENUE_OWNER role only when this was their last venue.
    const remaining = await VenueModel.countDocuments({ owner_user_id: venue!.owner_user_id });
    if (remaining === 0) await removeUserRole(venue!.owner_user_id, 'VENUE_OWNER');
    return true;
  },

  /** Un-approve a user's venues when their VENUE_OWNER role is revoked from Access. */
  async revokeApprovalForUser(userId: string) {
    const docs = await VenueModel.find({ owner_user_id: new Types.ObjectId(userId), status: 'APPROVED' });
    for (const v of docs) {
      v.status = 'REJECTED';
      v.rejected_at = new Date();
      v.reviewer_notes = 'Approval revoked — venue access was removed.';
      await v.save();
    }
    return true;
  },

  /** Draft a venue shell from an approved onboarding-meeting request so it shows
   * in the Onboarded Venues list (status DRAFT). Reuses the owner's open draft. */
  async createDraftFromApproval(prefill: {
    userId: string;
    name?: string;
    email?: string;
    phone?: string;
    category?: { super_category_id: string; category_id: string; sub_category_id: string } | null;
  }) {
    const v = await getOrCreate(prefill.userId);
    if (prefill.name && !v.venue_name) v.venue_name = prefill.name;
    if (prefill.name && !v.owner_name) v.owner_name = prefill.name;
    if (prefill.email && !v.owner_email) v.owner_email = prefill.email;
    if (prefill.phone && !v.owner_phone) v.owner_phone = prefill.phone;
    // Seed the category the applicant chose in the onboarding gate so the portal's
    // Edit Venue dialog prefills it. Never clobber a category an admin already set,
    // and never let a partial/invalid meeting category block the draft.
    if (prefill.category && !v.venue_category?.super_category_id) {
      try {
        // The meeting carries one triple, so the draft starts as a one-entry list.
        const category = await normalizeVenueCategoryInput(prefill.category);
        v.venue_categories = [category];
        v.venue_category = category;
      } catch {
        // Meeting had no valid Super→Cat→Sub triple — leave the category empty.
      }
    }
    v.status = 'DRAFT';
    await v.save();
    return toPub(v);
  },
};
