import type { AutoPodRole } from './auto-pod';

/**
 * Every word the Auto Pod surfaces render, assembled from the calling surface's
 * own translator.
 *
 * Each key is written out as a literal `t('…')` rather than built from a
 * namespace + a suffix, because `scripts/verify-translation-keys.mjs` greps
 * source for the literal string — a composed key is reported as
 * shipped-but-never-rendered and fails the Shared Gates job. Same shape (and
 * same reason) as `buildAttendanceLabels`.
 *
 * mWeb and the native app share `mweb.*`; every MUI portal shares `shell.*`.
 * The server stores one row per key path, so the two namespaces cannot collapse
 * into one — the values are kept word-for-word identical instead.
 */
export type AutoPodTranslate = (
  key: string,
  options?: { vars?: Record<string, string | number> },
) => string;

export interface AutoPodLabels {
  venueTitle: string;
  hostTitle: string;
  clubTitle: string;
  /** The three enrolment ticks, by role. */
  tick: (role: AutoPodRole) => string;
  tickPending: string;
  tickDone: string;
  needsAction: string;
  claimedByYou: string;
  acceptCta: string;
  assignMyselfCta: string;
  claimForClubCta: string;
  pickVenue: string;
  pickSlot: string;
  pickClub: string;
  confirmAccept: string;
  confirmAcceptBody: string;
  confirmAssign: string;
  confirmAssignBody: string;
  confirmClaim: string;
  confirmClaimBody: string;
  priceLabel: string;
  spotsLabel: string;
  expectedEarnings: (amount: string) => string;
  /** Who the offer is still waiting on — the first missing role. */
  waitingOn: (role: AutoPodRole) => string;
  /** Everyone the offer is still waiting on, in tick order. */
  waitingFor: (roles: AutoPodRole[]) => string;
  liveNow: string;
  viewPod: string;
  cancelled: string;
  expired: string;
  claimedElsewhere: string;
  /** Closes a dialog without acting. */
  dismiss: string;
  /** Empty state for the role whose queue is being rendered. */
  empty: (role: AutoPodRole) => string;
  noSlots: string;
  addAvailability: string;
  loadFailed: string;
  retry: string;
  /** The filters at the top of every queue page. */
  locationLabel: string;
  allLocations: string;
  changeLocation: string;
  categoryLabel: string;
  allCategories: string;
  noHostCategories: string;
  /** The card's city line: pinned by the first enrolment, or not yet. */
  pinnedTo: (city: string) => string;
  unpinned: string;
  /** The card's mode line on an offer with no venue to enrol. */
  virtualPod: string;
  /** The venue queue's own venue picker, and the category line under it. */
  venueLabel: string;
  noVenues: string;
  venueCategory: (path: string) => string;
  /** The same line for a venue in several categories — every path, primary first. */
  venueCategories: (paths: readonly string[]) => string;
  noVenueCategory: string;
  pickVenueFirst: string;
  /** Every card's live countdown to the offer being released unless everyone enrols. */
  expiresIn: (hours: number, minutes: number, seconds: number) => string;
  /** The slot picker: how far ahead it reaches, and what a slot pays the venue. */
  slotWindow: (days: number) => string;
  potentialEarning: (amount: string) => string;
  slotNotViable: string;
  acceptingWith: (venue: string) => string;
  /** The heading over the rows this viewer already enrolled in — one per role. */
  assignedHeading: (role: AutoPodRole) => string;
  /** Taking an enrolment back: the button, the warning and what it costs. */
  withdrawCta: string;
  withdrawTitle: string;
  withdrawWarning: string;
  withdrawPenalty: (points: number) => string;
  withdrawConfirm: string;
  withdrawn: string;
  /** The host's own numbers on the offer, and what they add up to. */
  ticketPrice: string;
  spotsField: string;
  spotsRange: (min: number, max: number) => string;
  projectionTitle: string;
  projectionHost: (amount: string) => string;
  projectionVenue: (amount: string) => string;
  projectionClub: (amount: string) => string;
  projectionFees: (amount: string) => string;
  projectionNotViable: string;
  /** A host's "Assign Myself" on an offer that takes its city from them. */
  pickLocationFirst: string;
  willPinTo: (city: string) => string;
  /** A pinned offer only takes a venue / club from its own city. */
  noVenueInCity: (city: string) => string;
  noClubInCity: (city: string) => string;
  /** The card's mode tag — every offer wears one. */
  modePhysical: string;
  modeVirtual: string;
  /** The card's price line while no host has priced the offer yet. */
  pricedByHost: string;
  /** The meeting details a host brings to a VIRTUAL offer when assigning. */
  meetingHint: string;
  meetingPlatform: string;
  meetingPlatformOther: string;
  meetingLink: string;
  meetingStart: string;
  meetingEnd: string;
  /** The card's link into everything it does not show up front. */
  viewDetails: string;
  /** The potential-earnings calculator every queue card can open. */
  viewEarningsCta: string;
  earningsTitle: string;
  /** The venue calculator: one row per space, priced by the venue itself. */
  earningsSpacesHint: string;
  earningsSpaceCapacity: (capacity: number) => string;
  earningsWholeVenue: string;
  earningsNoSpaces: string;
  /** "Potential Earnings (Ticket Price x Slots): ₹250 × 6 = ₹1,500" */
  earningsFormula: (price: string, capacity: number, total: string) => string;
  /** The host calculator: the venue's ceiling, then the host's own numbers. */
  earningsTotalSpots: (spots: number) => string;
  earningsAddPrice: string;
  earningsPricePositive: string;
  earningsEnterPrice: string;
  /** "You could earn" with no figure yet — the card's default. */
  earningsUnknown: string;
  close: string;
  closeAria: string;
}

/** "a venue, a host, a club admin" — the missing roles as one list. */
const joinRoles = (roles: AutoPodRole[], name: Record<AutoPodRole, string>) =>
  roles.map((role) => name[role]).join(', ');

/** Between the levels of one category ("Sports › Racket › Badminton"). */
const VENUE_CATEGORY_LEVEL_SEPARATOR = ' › ';
/** Between two categories on the one line a venue's categories are written on. */
const VENUE_CATEGORY_LIST_SEPARATOR = ' · ';

/** One category path reads as the singular line it always was; several share the plural one. */
const venueCategoriesLine = (
  paths: readonly string[],
  one: (path: string) => string,
  many: (joined: string) => string,
): string => {
  const joined = paths.join(VENUE_CATEGORY_LIST_SEPARATOR);
  return paths.length === 1 ? one(joined) : many(joined);
};

/** One Super → Category → Sub entry as a venue carries it — ids, names, or both. */
export interface VenueCategoryEntry {
  super_category_id?: string | null;
  category_id?: string | null;
  sub_category_id?: string | null;
  super_category_name?: string | null;
  category_name?: string | null;
  sub_category_name?: string | null;
}

/** A venue as any query answers it: the list, the legacy single triple, or both. */
export interface VenueCategoryCarrier<T extends VenueCategoryEntry = VenueCategoryEntry> {
  venue_categories?: readonly T[] | null;
  venue_category?: T | null;
}

const VENUE_CATEGORY_FIELDS = [
  'super_category_id',
  'category_id',
  'sub_category_id',
  'super_category_name',
  'category_name',
  'sub_category_name',
] as const;

/** False for the all-blank triple a venue with no category answers with. */
const hasVenueCategory = (entry: VenueCategoryEntry): boolean =>
  VENUE_CATEGORY_FIELDS.some((field) => !!entry[field]);

/**
 * Every category a venue belongs to, primary first: `venue_categories` when it
 * has entries, else the legacy `venue_category` as a one-entry list, else `[]`.
 * The client twin of the server's `venueCategoriesOf` — read a venue's
 * categories through this, never through `venue_category` alone.
 */
export function venueCategoryList<T extends VenueCategoryEntry>(venue?: VenueCategoryCarrier<T> | null): T[] {
  const list = (venue?.venue_categories ?? []).filter(hasVenueCategory);
  if (list.length > 0) return list;
  const legacy = venue?.venue_category;
  return legacy && hasVenueCategory(legacy) ? [legacy] : [];
}

/** "Sports › Racket › Badminton" for each of the venue's categories, primary first; nameless entries dropped. */
export function venueCategoryPaths(venue?: VenueCategoryCarrier | null): string[] {
  return venueCategoryList(venue)
    .map((entry) =>
      [entry.super_category_name, entry.category_name, entry.sub_category_name]
        .filter(Boolean)
        .join(VENUE_CATEGORY_LEVEL_SEPARATOR),
    )
    .filter(Boolean);
}

/** The distinct ids the venue carries at one level, primary first — e.g. every middle Category a search starts from. */
export function venueCategoryLevelIds(
  venue: VenueCategoryCarrier | null | undefined,
  level: 'super_category_id' | 'category_id' | 'sub_category_id',
): string[] {
  const ids = venueCategoryList(venue).flatMap((entry) => {
    const id = entry[level];
    return id ? [id] : [];
  });
  return [...new Set(ids)];
}

/** A venue summary as the partner searches answer it: labels only. */
export interface VenueCategoryLabels {
  /** The primary category's label — all an older answer carries. */
  category?: string | null;
  /** Every category's label, primary first. */
  categories?: readonly string[] | null;
}

/**
 * Every category label a venue summary carries, primary first: `categories`
 * when it has any, else the lone `category`, else `[]`. The caller joins them
 * with its own separator.
 */
export function venueCategoryLabels(venue?: VenueCategoryLabels | null): string[] {
  const labels = (venue?.categories ?? []).filter(Boolean);
  if (labels.length > 0) return labels;
  return venue?.category ? [venue.category] : [];
}

/**
 * Does ANY of the venue's categories carry this sub category? What makes a
 * venue eligible for an Auto Pod (`row.sub_category_id`) or a match for a
 * club — comparing the primary alone hides a venue that hosts it second.
 * False when either side has no sub category.
 */
export function venueHostsSubCategory(
  venue: VenueCategoryCarrier | null | undefined,
  subCategoryId?: string | null,
): boolean {
  return !!subCategoryId && venueCategoryLevelIds(venue, 'sub_category_id').includes(subCategoryId);
}

/** mWeb + native (`mweb.autoPods.*`). */
export function mwebAutoPodLabels(t: AutoPodTranslate): AutoPodLabels {
  const tickByRole: Record<AutoPodRole, string> = {
    venue: t('mweb.autoPods.tickVenue'),
    host: t('mweb.autoPods.tickHost'),
    club: t('mweb.autoPods.tickClubAdmin'),
  };
  const waitingByRole: Record<AutoPodRole, string> = {
    venue: t('mweb.autoPods.waitingVenue'),
    host: t('mweb.autoPods.waitingHost'),
    club: t('mweb.autoPods.waitingClub'),
  };
  const emptyByRole: Record<AutoPodRole, string> = {
    venue: t('mweb.autoPods.emptyVenue'),
    host: t('mweb.autoPods.emptyHost'),
    club: t('mweb.autoPods.emptyClub'),
  };
  const roleName: Record<AutoPodRole, string> = {
    venue: t('mweb.autoPods.roleVenue'),
    host: t('mweb.autoPods.roleHost'),
    club: t('mweb.autoPods.roleClub'),
  };
  const assignedByRole: Record<AutoPodRole, string> = {
    venue: t('mweb.autoPods.assignedVenue'),
    host: t('mweb.autoPods.assignedHost'),
    club: t('mweb.autoPods.assignedClub'),
  };
  return {
    venueTitle: t('mweb.autoPods.venueTitle'),
    hostTitle: t('mweb.autoPods.hostTitle'),
    clubTitle: t('mweb.autoPods.clubTitle'),
    tick: (role) => tickByRole[role],
    tickPending: t('mweb.autoPods.tickPending'),
    tickDone: t('mweb.autoPods.tickDone'),
    needsAction: t('mweb.autoPods.needsAction'),
    claimedByYou: t('mweb.autoPods.claimedByYou'),
    acceptCta: t('mweb.autoPods.acceptCta'),
    assignMyselfCta: t('mweb.autoPods.assignMyselfCta'),
    claimForClubCta: t('mweb.autoPods.claimForClubCta'),
    pickVenue: t('mweb.autoPods.pickVenue'),
    pickSlot: t('mweb.autoPods.pickSlot'),
    pickClub: t('mweb.autoPods.pickClub'),
    confirmAccept: t('mweb.autoPods.confirmAccept'),
    confirmAcceptBody: t('mweb.autoPods.confirmAcceptAnyOrder'),
    confirmAssign: t('mweb.autoPods.confirmAssign'),
    confirmAssignBody: t('mweb.autoPods.confirmAssignClubNext'),
    confirmClaim: t('mweb.autoPods.confirmClaim'),
    confirmClaimBody: t('mweb.autoPods.confirmClaimBody'),
    priceLabel: t('mweb.autoPods.priceLabel'),
    spotsLabel: t('mweb.autoPods.spotsLabel'),
    expectedEarnings: (amount) => t('mweb.autoPods.expectedEarnings', { vars: { amount } }),
    waitingOn: (role) => waitingByRole[role],
    waitingFor: (roles) =>
      t('mweb.autoPods.waitingFor', { vars: { roles: joinRoles(roles, roleName) } }),
    liveNow: t('mweb.autoPods.liveNow'),
    viewPod: t('mweb.autoPods.viewPod'),
    cancelled: t('mweb.autoPods.cancelled'),
    expired: t('mweb.autoPods.expired'),
    claimedElsewhere: t('mweb.autoPods.claimedElsewhere'),
    dismiss: t('mweb.autoPods.dismiss'),
    empty: (role) => emptyByRole[role],
    noSlots: t('mweb.autoPods.noSlots'),
    addAvailability: t('mweb.autoPods.addAvailability'),
    loadFailed: t('mweb.autoPods.loadFailed'),
    retry: t('mweb.autoPods.retry'),
    locationLabel: t('mweb.autoPods.locationLabel'),
    allLocations: t('mweb.autoPods.allLocations'),
    changeLocation: t('mweb.autoPods.changeLocation'),
    categoryLabel: t('mweb.autoPods.categoryLabel'),
    allCategories: t('mweb.autoPods.allCategories'),
    noHostCategories: t('mweb.autoPods.noHostCategories'),
    pinnedTo: (city) => t('mweb.autoPods.pinnedTo', { vars: { city } }),
    unpinned: t('mweb.autoPods.unpinned'),
    virtualPod: t('mweb.autoPods.virtualPod'),
    venueLabel: t('mweb.autoPods.venueLabel'),
    noVenues: t('mweb.autoPods.noVenues'),
    venueCategory: (path) => t('mweb.autoPods.venueCategory', { vars: { path } }),
    venueCategories: (paths) =>
      venueCategoriesLine(
        paths,
        (path) => t('mweb.autoPods.venueCategory', { vars: { path } }),
        (joined) => t('mweb.autoPods.venueCategoriesMany', { vars: { paths: joined } }),
      ),
    noVenueCategory: t('mweb.autoPods.noVenueCategory'),
    pickVenueFirst: t('mweb.autoPods.pickVenueFirst'),
    expiresIn: (hours, minutes, seconds) =>
      t('mweb.autoPods.expiresIn', { vars: { hours, minutes, seconds } }),
    slotWindow: (days) => t('mweb.autoPods.slotWindow', { vars: { days } }),
    potentialEarning: (amount) => t('mweb.autoPods.potentialEarning', { vars: { amount } }),
    slotNotViable: t('mweb.autoPods.slotNotViable'),
    acceptingWith: (venue) => t('mweb.autoPods.acceptingWith', { vars: { venue } }),
    assignedHeading: (role) => assignedByRole[role],
    withdrawCta: t('mweb.autoPods.withdrawCta'),
    withdrawTitle: t('mweb.autoPods.withdrawTitle'),
    withdrawWarning: t('mweb.autoPods.withdrawWarning'),
    withdrawPenalty: (points) => t('mweb.autoPods.withdrawPenalty', { vars: { points } }),
    withdrawConfirm: t('mweb.autoPods.withdrawConfirm'),
    withdrawn: t('mweb.autoPods.withdrawn'),
    ticketPrice: t('mweb.autoPods.ticketPrice'),
    spotsField: t('mweb.autoPods.spotsField'),
    spotsRange: (min, max) => t('mweb.autoPods.spotsRange', { vars: { min, max } }),
    projectionTitle: t('mweb.autoPods.projectionTitle'),
    projectionHost: (amount) => t('mweb.autoPods.projectionHost', { vars: { amount } }),
    projectionVenue: (amount) => t('mweb.autoPods.projectionVenue', { vars: { amount } }),
    projectionClub: (amount) => t('mweb.autoPods.projectionClub', { vars: { amount } }),
    projectionFees: (amount) => t('mweb.autoPods.projectionFees', { vars: { amount } }),
    projectionNotViable: t('mweb.autoPods.projectionNotViable'),
    pickLocationFirst: t('mweb.autoPods.pickLocationFirst'),
    willPinTo: (city) => t('mweb.autoPods.willPinTo', { vars: { city } }),
    noVenueInCity: (city) => t('mweb.autoPods.noVenueInCity', { vars: { city } }),
    noClubInCity: (city) => t('mweb.autoPods.noClubInCity', { vars: { city } }),
    modePhysical: t('mweb.autoPods.modePhysical'),
    modeVirtual: t('mweb.autoPods.modeVirtual'),
    pricedByHost: t('mweb.autoPods.pricedByHost'),
    meetingHint: t('mweb.autoPods.meetingHint'),
    meetingPlatform: t('mweb.autoPods.meetingPlatform'),
    meetingPlatformOther: t('mweb.autoPods.meetingPlatformOther'),
    meetingLink: t('mweb.autoPods.meetingLink'),
    meetingStart: t('mweb.autoPods.meetingStart'),
    meetingEnd: t('mweb.autoPods.meetingEnd'),
      viewDetails: t('mweb.autoPods.viewDetails'),
      viewEarningsCta: t('mweb.autoPods.viewEarningsCta'),
      earningsTitle: t('mweb.autoPods.earningsTitle'),
      earningsSpacesHint: t('mweb.autoPods.earningsSpacesHint'),
      earningsSpaceCapacity: (capacity) =>
        t('mweb.autoPods.earningsSpaceCapacity', { vars: { capacity } }),
      earningsWholeVenue: t('mweb.autoPods.earningsWholeVenue'),
      earningsNoSpaces: t('mweb.autoPods.earningsNoSpaces'),
      earningsFormula: (price, capacity, total) =>
        t('mweb.autoPods.earningsFormula', { vars: { price, capacity, total } }),
      earningsTotalSpots: (spots) => t('mweb.autoPods.earningsTotalSpots', { vars: { spots } }),
      earningsAddPrice: t('mweb.autoPods.earningsAddPrice'),
      earningsPricePositive: t('mweb.autoPods.earningsPricePositive'),
      earningsEnterPrice: t('mweb.autoPods.earningsEnterPrice'),
      earningsUnknown: t('mweb.autoPods.earningsUnknown'),
      close: t('mweb.autoPods.close'),
      closeAria: t('mweb.autoPods.closeAria'),
  };
}

/** The MUI portals (`shell.autoPods.*`) — word-for-word the same copy. */
export function shellAutoPodLabels(t: AutoPodTranslate): AutoPodLabels {
  const tickByRole: Record<AutoPodRole, string> = {
    venue: t('shell.autoPods.tickVenue'),
    host: t('shell.autoPods.tickHost'),
    club: t('shell.autoPods.tickClubAdmin'),
  };
  const waitingByRole: Record<AutoPodRole, string> = {
    venue: t('shell.autoPods.waitingVenue'),
    host: t('shell.autoPods.waitingHost'),
    club: t('shell.autoPods.waitingClub'),
  };
  const emptyByRole: Record<AutoPodRole, string> = {
    venue: t('shell.autoPods.emptyVenue'),
    host: t('shell.autoPods.emptyHost'),
    club: t('shell.autoPods.emptyClub'),
  };
  const roleName: Record<AutoPodRole, string> = {
    venue: t('shell.autoPods.roleVenue'),
    host: t('shell.autoPods.roleHost'),
    club: t('shell.autoPods.roleClub'),
  };
  const assignedByRole: Record<AutoPodRole, string> = {
    venue: t('shell.autoPods.assignedVenue'),
    host: t('shell.autoPods.assignedHost'),
    club: t('shell.autoPods.assignedClub'),
  };
  return {
    venueTitle: t('shell.autoPods.venueTitle'),
    hostTitle: t('shell.autoPods.hostTitle'),
    clubTitle: t('shell.autoPods.clubTitle'),
    tick: (role) => tickByRole[role],
    tickPending: t('shell.autoPods.tickPending'),
    tickDone: t('shell.autoPods.tickDone'),
    needsAction: t('shell.autoPods.needsAction'),
    claimedByYou: t('shell.autoPods.claimedByYou'),
    acceptCta: t('shell.autoPods.acceptCta'),
    assignMyselfCta: t('shell.autoPods.assignMyselfCta'),
    claimForClubCta: t('shell.autoPods.claimForClubCta'),
    pickVenue: t('shell.autoPods.pickVenue'),
    pickSlot: t('shell.autoPods.pickSlot'),
    pickClub: t('shell.autoPods.pickClub'),
    confirmAccept: t('shell.autoPods.confirmAccept'),
    confirmAcceptBody: t('shell.autoPods.confirmAcceptAnyOrder'),
    confirmAssign: t('shell.autoPods.confirmAssign'),
    confirmAssignBody: t('shell.autoPods.confirmAssignClubNext'),
    confirmClaim: t('shell.autoPods.confirmClaim'),
    confirmClaimBody: t('shell.autoPods.confirmClaimBody'),
    priceLabel: t('shell.autoPods.priceLabel'),
    spotsLabel: t('shell.autoPods.spotsLabel'),
    expectedEarnings: (amount) => t('shell.autoPods.expectedEarnings', { vars: { amount } }),
    waitingOn: (role) => waitingByRole[role],
    waitingFor: (roles) =>
      t('shell.autoPods.waitingFor', { vars: { roles: joinRoles(roles, roleName) } }),
    liveNow: t('shell.autoPods.liveNow'),
    viewPod: t('shell.autoPods.viewPod'),
    cancelled: t('shell.autoPods.cancelled'),
    expired: t('shell.autoPods.expired'),
    claimedElsewhere: t('shell.autoPods.claimedElsewhere'),
    dismiss: t('shell.autoPods.dismiss'),
    empty: (role) => emptyByRole[role],
    noSlots: t('shell.autoPods.noSlots'),
    addAvailability: t('shell.autoPods.addAvailability'),
    loadFailed: t('shell.autoPods.loadFailed'),
    retry: t('shell.autoPods.retry'),
    locationLabel: t('shell.autoPods.locationLabel'),
    allLocations: t('shell.autoPods.allLocations'),
    changeLocation: t('shell.autoPods.changeLocation'),
    categoryLabel: t('shell.autoPods.categoryLabel'),
    allCategories: t('shell.autoPods.allCategories'),
    noHostCategories: t('shell.autoPods.noHostCategories'),
    pinnedTo: (city) => t('shell.autoPods.pinnedTo', { vars: { city } }),
    unpinned: t('shell.autoPods.unpinned'),
    virtualPod: t('shell.autoPods.virtualPod'),
    venueLabel: t('shell.autoPods.venueLabel'),
    noVenues: t('shell.autoPods.noVenues'),
    venueCategory: (path) => t('shell.autoPods.venueCategory', { vars: { path } }),
    venueCategories: (paths) =>
      venueCategoriesLine(
        paths,
        (path) => t('shell.autoPods.venueCategory', { vars: { path } }),
        (joined) => t('shell.autoPods.venueCategoriesMany', { vars: { paths: joined } }),
      ),
    noVenueCategory: t('shell.autoPods.noVenueCategory'),
    pickVenueFirst: t('shell.autoPods.pickVenueFirst'),
    expiresIn: (hours, minutes, seconds) =>
      t('shell.autoPods.expiresIn', { vars: { hours, minutes, seconds } }),
    slotWindow: (days) => t('shell.autoPods.slotWindow', { vars: { days } }),
    potentialEarning: (amount) => t('shell.autoPods.potentialEarning', { vars: { amount } }),
    slotNotViable: t('shell.autoPods.slotNotViable'),
    acceptingWith: (venue) => t('shell.autoPods.acceptingWith', { vars: { venue } }),
    assignedHeading: (role) => assignedByRole[role],
    withdrawCta: t('shell.autoPods.withdrawCta'),
    withdrawTitle: t('shell.autoPods.withdrawTitle'),
    withdrawWarning: t('shell.autoPods.withdrawWarning'),
    withdrawPenalty: (points) => t('shell.autoPods.withdrawPenalty', { vars: { points } }),
    withdrawConfirm: t('shell.autoPods.withdrawConfirm'),
    withdrawn: t('shell.autoPods.withdrawn'),
    ticketPrice: t('shell.autoPods.ticketPrice'),
    spotsField: t('shell.autoPods.spotsField'),
    spotsRange: (min, max) => t('shell.autoPods.spotsRange', { vars: { min, max } }),
    projectionTitle: t('shell.autoPods.projectionTitle'),
    projectionHost: (amount) => t('shell.autoPods.projectionHost', { vars: { amount } }),
    projectionVenue: (amount) => t('shell.autoPods.projectionVenue', { vars: { amount } }),
    projectionClub: (amount) => t('shell.autoPods.projectionClub', { vars: { amount } }),
    projectionFees: (amount) => t('shell.autoPods.projectionFees', { vars: { amount } }),
    projectionNotViable: t('shell.autoPods.projectionNotViable'),
    pickLocationFirst: t('shell.autoPods.pickLocationFirst'),
    willPinTo: (city) => t('shell.autoPods.willPinTo', { vars: { city } }),
    noVenueInCity: (city) => t('shell.autoPods.noVenueInCity', { vars: { city } }),
    noClubInCity: (city) => t('shell.autoPods.noClubInCity', { vars: { city } }),
    modePhysical: t('shell.autoPods.modePhysical'),
    modeVirtual: t('shell.autoPods.modeVirtual'),
    pricedByHost: t('shell.autoPods.pricedByHost'),
    meetingHint: t('shell.autoPods.meetingHint'),
    meetingPlatform: t('shell.autoPods.meetingPlatform'),
    meetingPlatformOther: t('shell.autoPods.meetingPlatformOther'),
    meetingLink: t('shell.autoPods.meetingLink'),
    meetingStart: t('shell.autoPods.meetingStart'),
    meetingEnd: t('shell.autoPods.meetingEnd'),
      viewDetails: t('shell.autoPods.viewDetails'),
      viewEarningsCta: t('shell.autoPods.viewEarningsCta'),
      earningsTitle: t('shell.autoPods.earningsTitle'),
      earningsSpacesHint: t('shell.autoPods.earningsSpacesHint'),
      earningsSpaceCapacity: (capacity) =>
        t('shell.autoPods.earningsSpaceCapacity', { vars: { capacity } }),
      earningsWholeVenue: t('shell.autoPods.earningsWholeVenue'),
      earningsNoSpaces: t('shell.autoPods.earningsNoSpaces'),
      earningsFormula: (price, capacity, total) =>
        t('shell.autoPods.earningsFormula', { vars: { price, capacity, total } }),
      earningsTotalSpots: (spots) => t('shell.autoPods.earningsTotalSpots', { vars: { spots } }),
      earningsAddPrice: t('shell.autoPods.earningsAddPrice'),
      earningsPricePositive: t('shell.autoPods.earningsPricePositive'),
      earningsEnterPrice: t('shell.autoPods.earningsEnterPrice'),
      earningsUnknown: t('shell.autoPods.earningsUnknown'),
      close: t('shell.autoPods.close'),
      closeAria: t('shell.autoPods.closeAria'),
  };
}

/**
 * The "Normal Pod or Auto Pod?" question every portal's New Pod button asks.
 *
 * Same literal-key rule as the labels above: `verify-translation-keys.mjs` greps
 * source for the exact `t('…')` string, so each one is written out in full.
 */
export interface PodKindLabels {
  /** The button that asks the question. */
  newPodCta: string;
  title: string;
  subtitle: string;
  normalTitle: string;
  normalDesc: string;
  autoTitle: string;
  autoDesc: string;
  dismiss: string;
}

/**
 * mWeb and the native app (`mweb.podKind.*`, one namespace for both — rule 27).
 *
 * The question is the same one the portals ask; the namespace differs because
 * the server stores one row per key path, so the two cannot collapse into one.
 * The values are kept word-for-word identical instead.
 */
export function mwebPodKindLabels(t: AutoPodTranslate): PodKindLabels {
  return {
    newPodCta: t('mweb.podKind.newPodCta'),
    title: t('mweb.podKind.title'),
    subtitle: t('mweb.podKind.subtitle'),
    normalTitle: t('mweb.podKind.normalTitle'),
    normalDesc: t('mweb.podKind.normalDesc'),
    autoTitle: t('mweb.podKind.autoTitle'),
    autoDesc: t('mweb.podKind.autoDesc'),
    dismiss: t('mweb.podKind.dismiss'),
  };
}

/** The MUI portals (`shell.podKind.*`). */
export function shellPodKindLabels(t: AutoPodTranslate): PodKindLabels {
  return {
    newPodCta: t('shell.podKind.newPodCta'),
    title: t('shell.podKind.title'),
    subtitle: t('shell.podKind.subtitle'),
    normalTitle: t('shell.podKind.normalTitle'),
    normalDesc: t('shell.podKind.normalDesc'),
    autoTitle: t('shell.podKind.autoTitle'),
    autoDesc: t('shell.podKind.autoDesc'),
    dismiss: t('shell.podKind.dismiss'),
  };
}
