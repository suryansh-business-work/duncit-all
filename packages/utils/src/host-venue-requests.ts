/**
 * What a host hears about their venue booking requests — a counter to answer, a
 * rejection, or a request that cancelled itself — and the quick re-request that
 * starts from their last terms. Shared by mWeb and the native apps, which differ
 * only in how the card and the sheet are drawn.
 */
import type { VenueOfferPrefill } from './venue-offer';
import type { WaitingRow } from './venue-request-toast';

export type HostVenueRequestKind = 'COUNTERED' | 'REJECTED' | 'EXPIRED' | 'HOST_REJECTED';

/** One row of `hostVenueRequestUpdates`. */
export interface HostVenueRequestUpdate {
  kind: HostVenueRequestKind;
  pod_id: string;
  pod_title: string;
  pod_type: string;
  no_of_spots: number;
  venue_id: string;
  venue_name: string;
  /** A venue the host chose themselves, rejected by Duncit: there is no venue_id. */
  own_venue?: boolean;
  start_at: string;
  end_at: string;
  reason?: string | null;
  happened_at: string;
  auto_cancel_in_seconds?: number | null;
  terms?: {
    model: string;
    rate: number;
    pets: boolean;
    offerings: readonly string[];
    note: string;
    space_label: string;
  } | null;
}

/** An update as the card's watcher reads it: a host has one per pod. */
export type HostVenueRequestRow = HostVenueRequestUpdate & { slot_id: string };

export const hostRequestRows = (updates: readonly HostVenueRequestUpdate[]): HostVenueRequestRow[] =>
  updates.map((update) => ({ ...update, slot_id: update.pod_id }));

/** Which copy and look a state takes; a counter the host turned down reads as a rejection. */
export type HostRequestTone = 'countered' | 'rejected' | 'expired';

export function hostRequestTone(kind: HostVenueRequestKind): HostRequestTone {
  if (kind === 'COUNTERED') return 'countered';
  return kind === 'EXPIRED' ? 'expired' : 'rejected';
}

/**
 * The host's last terms as a new request starts from them, or undefined when
 * the request predates offers. The window is the one they asked for; the quick
 * form keeps it when the newly picked venue is free then.
 */
export function hostRequestPrefill(update: Readonly<HostVenueRequestUpdate> | null | undefined): VenueOfferPrefill | undefined {
  if (!update?.terms) return undefined;
  return { ...update.terms, start_at: update.start_at, end_at: update.end_at };
}

/**
 * The previous window, when the picked venue is open and free for it — the quick
 * re-request then needs only a venue. Null when it is not, or a window is
 * already picked.
 */
export function windowToKeep(
  picks: { tiles: readonly { start_at: string }[]; endsFor: (startIso: string | null) => string[] },
  previous: { start: string; end: string } | null | undefined,
  picked: string
): { start: string; end: string } | null {
  if (!previous || picked) return null;
  const wanted = Date.parse(previous.start);
  const tile = picks.tiles.find((item) => Date.parse(item.start_at) === wanted);
  if (!tile) return null;
  const end = picks.endsFor(tile.start_at).find((option) => Date.parse(option) === Date.parse(previous.end));
  return end ? { start: tile.start_at, end } : null;
}

/**
 * The resubmit form's fast mode: a sheet at the foot of the screen that asks
 * only for a venue, a time and the price, everything else carried over from the
 * last request. The surface supplies the wording (its own namespace).
 */
export interface QuickResubmit {
  title: string;
  hint: string;
  cta: string;
  moreLabel: string;
  /** The venue that said no (or countered): not offered again here. */
  excludeVenueId?: string;
  /** The window asked for last time, picked again when the new venue is free then. */
  keepWindow?: { start: string; end: string };
  /**
   * Runs before the request is sent, with what will be sent — the home card
   * declines the open counter here. A throw stops the send and is shown.
   */
  beforeSend?: (input: Readonly<{ venue_id: string; venue_offer: unknown }>) => Promise<void>;
}

/** What the fast mode asks for; anything else in error opens the rest of the form. */
const QUICK_FIELDS: ReadonlySet<string> = new Set([
  'venue_id',
  'offer_start',
  'offer_end',
  'pax',
  'venue_offer_model',
  'venue_offer_rate',
  'free_reason',
  'free_details',
  'free_accepted',
]);

export const hasHiddenQuickError = (errors: Readonly<Record<string, unknown>>) =>
  Object.keys(errors).some((name) => !QUICK_FIELDS.has(name));

/** A fast request starts with the last terms and no venue or time picked: those are what is being changed. */
export const quickStartValues = <
  Values extends { venue_id: string; offer_start: string; offer_end: string; space_label: string },
>(
  values: Values
): Values => ({
  ...values,
  venue_id: '',
  offer_start: '',
  offer_end: '',
  space_label: '',
});

/** The card's title, caption and action for each of the three things a host hears. */
const HOST_REQUEST_COPY: Record<HostRequestTone, { title: string; caption: string; action: string; tag: string }> = {
  countered: {
    title: 'mweb.hostRequestToast.titleCountered',
    caption: 'mweb.hostRequestToast.captionCountered',
    action: 'mweb.hostRequestToast.actionCountered',
    tag: 'mweb.hostRequestToast.tagCountered',
  },
  rejected: {
    title: 'mweb.hostRequestToast.titleRejected',
    caption: 'mweb.hostRequestToast.captionRejected',
    action: 'mweb.hostRequestToast.actionDeclined',
    tag: 'mweb.hostRequestToast.tagRejected',
  },
  expired: {
    title: 'mweb.hostRequestToast.titleExpired',
    caption: 'mweb.hostRequestToast.captionExpired',
    action: 'mweb.hostRequestToast.actionDeclined',
    tag: 'mweb.hostRequestToast.tagExpired',
  },
};

/** A rejected external venue is answered by fixing it, not by choosing another venue partner. */
const EXTERNAL_VENUE_COPY = {
  title: 'mweb.hostVenue.rejectedTitle',
  caption: 'mweb.hostVenue.rejectedCaption',
  action: 'mweb.hostVenue.toastAction',
};

type HostRequestTranslate = (key: string, options?: { vars?: Record<string, string | number> }) => string;

/**
 * The host's card as the first (most urgent) update words it, with its title. Null with nothing to
 * say. Each platform adds its own colour and icon for `key`.
 */
export function hostRequestWords(rows: readonly WaitingRow<HostVenueRequestRow>[], t: HostRequestTranslate) {
  const [first] = rows;
  if (!first) return null;
  const key = hostRequestTone(first.kind);
  const copy = first.own_venue ? EXTERNAL_VENUE_COPY : HOST_REQUEST_COPY[key];
  const look = {
    testId: 'host-request-toast',
    region: t('mweb.hostRequestToast.region'),
    listLabel: t('mweb.hostRequestToast.listLabel'),
    action: t(copy.action),
    caption: t(copy.caption),
    openLabel: (row: WaitingRow<HostVenueRequestRow>) =>
      t('mweb.hostRequestToast.open', { vars: { pod: row.pod_title, venue: row.venue_name } }),
    rowNote: (row: WaitingRow<HostVenueRequestRow>) =>
      `${t(HOST_REQUEST_COPY[hostRequestTone(row.kind)].tag)} · ${row.pod_title}`,
  };
  const title = rows.length === 1 ? t(copy.title) : t('mweb.hostRequestToast.titleMany', { vars: { count: rows.length } });
  return { key, look, title };
}
