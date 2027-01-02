/**
 * Venue booking by offer. The host names the window, the guests (the venue's
 * minimum up to the pod's spots), the price terms and what the venue should
 * provide; the server prices them with the venue's own charges and holds the
 * time for the pod as a PENDING VenueSlot carrying the offer. Then the two
 * sides bargain in the pod's venue chat: whoever's move it is accepts
 * (venueSlot.approveRequest / hostAccept), rejects (declineRequest /
 * hostReject) or counters (counter / hostCounter) — until one side accepts,
 * one rejects or the answer runs past the venue's response time. Accepting
 * freezes the agreed quote as the booking's price_snapshot (and, per guest, the
 * basis it is priced again on at completion). A host booking their own venue
 * confirms at once.
 *
 * Every move is written against the offer as the mover read it (venueOffer.cas)
 * so two answers can never both land; every move is posted to the chat and
 * told to the other side.
 */
import { GraphQLError } from 'graphql';
import { Types, type ClientSession } from 'mongoose';
import { VenueSlotModel, type IVenueSlot } from '@modules/venues/venueSlot/venueSlot.model';
import { applyApproval, applyDecline } from '@modules/venues/venueSlot/venueSlot.service';
import { PodModel } from '@modules/pods/pod/pod.model';
import { venueOfferSettingsOf } from '@modules/venues/venue/venue.offerSettings';
import { getAppTimeZone } from '@utils/app-time';
import { logs } from '@observability/log';
import {
  busyWindows,
  fail,
  loadVenue,
  moneyRates,
  parseWindow,
  pricingOf,
  spaceCapacity,
  type HoldRef,
  type SpaceVenue,
} from '@modules/venues/venuePricing/venuePricing.service';
import { checkBookable } from '@modules/venues/venuePricing/venuePricing.availability';
import { cleanMinGuests, cleanOfferImages, cleanOfferNote, cleanOfferings, openingMinGuests } from './venueOffer.ask';
import { asRead, assertOfferOpen, assertRound, nextMove, staleOffer } from './venueOffer.cas';
import { postOfferLine } from './venueOffer.chat';
import { answerDeadline, holdWindow, type PricedOffer } from './venueOffer.hold';
import { assertCounterLeft } from './venueOffer.limits';
import {
  holdHostTerms,
  loadTermsPod,
  payoutView,
  podTermsAfter,
  previewPayout,
  savePodTerms,
  type PayoutView,
  type PodTermsInput,
} from './venueOffer.hostTerms';
import { inAppOfferNote, tellHostsOfCounter, tellVenueOfOffer } from './venueOffer.notify';
import { closeVenueRequestPush, startVenueRequestPush } from './venueRequestPush';
import { assertHostMinGuestsMeetVenue, assertHostPriceMeetsVenue, assertVenueStillAutoAccepts } from './venueOffer.minimums';
import { frozenCharges, quoteProposal, termsProblem } from './venueOffer.quote';
import { inclusionOf, type PriceInclusion } from '@modules/venues/venuePricing/venuePricing.split';
import { currentTerms, offerView } from './venueOffer.view';
import {
  FREE_OFFER_MODEL,
  isFreeArrangement,
  type FreeJustification,
  type OfferCharges,
  type OfferQuote,
  type VenueOffer,
  type VenueOfferHostTerms,
  type VenueOfferPrior,
  type VenueOfferProposal,
  type VenueOfferRequest,
  type VenueOfferParty,
  type VenueOfferTerms,
} from './venueOffer.types';

const DAY_MS = 86_400_000;

type Venue = Awaited<ReturnType<typeof loadVenue>>;

/** A counter's terms: the price, optionally a new minimum and new points (omitted = unchanged), and its own photos. */
export interface VenueOfferMoveTerms extends VenueOfferTerms {
  min_guests?: number | null;
  offerings?: string[] | null;
  /** Photos uploaded from the mover's device; omitted = none. */
  images?: string[] | null;
}

/**
 * How `prepare` checks an offer. A host's opening offer (Create Pod's quote,
 * create, edit, resubmit) sets `hostTerms`; the flows whose terms the venue
 * names itself (Auto Pods, Pod Requests, change requests) set none.
 */
export interface OfferCheckOptions {
  /** Price the fewest guests at the venue's own minimum, as a host's opening offer is. */
  atVenueMinimum?: boolean;
  /** The offer may be FREE (a host's opening offer only). */
  allowFree?: boolean;
  /** The terms are the host's: held to the venue's business amount and minimum spend (venueOffer.minimums). */
  hostTerms?: boolean;
  /**
   * The pod's lead host, when one is known: their venue-offer pricing
   * switches win over the venue's (finance/pricingInclusion).
   */
  hostUserId?: string | null;
  /**
   * Create Pod's own money terms: with them the preview also says what the
   * host (`payoutHostId`) takes home at the pod's minimum and full.
   */
  podTerms?: { ticket_price?: number | null; min_paid_guests?: number | null; pod_type?: string | null } | null;
  payoutHostId?: string | null;
}

/**
 * Whose switches price a set of terms: the host's (else the venue's, else
 * Finance's) for a new offer, or exactly the ones the negotiation opened with
 * (`inclusion`) for a counter — one negotiation is never priced two ways.
 */
export interface PricingBasis {
  hostUserId?: string | null;
  inclusion?: PriceInclusion;
}

function assertTerms(terms: Partial<VenueOfferTerms>, allowFree = false) {
  const problem = termsProblem(terms, { allowFree });
  if (problem) fail('BAD_USER_INPUT', problem);
}

/** A FREE request carries no money, whatever amount a client sent with it. */
export const freeRateFixed = <T extends VenueOfferRequest>(req: T): T =>
  req.model === FREE_OFFER_MODEL ? { ...req, rate: 0 } : req;

/** A free venue or a free pod is answered by accepting or declining it — never by a counter (FREE_NO_COUNTER). */
export function assertCounterable(offer: Pick<VenueOffer, 'model' | 'free_pod'>) {
  if (!isFreeArrangement(offer)) return;
  throw new GraphQLError('This booking is free — the venue can only accept or decline it', {
    extensions: { code: 'BAD_REQUEST', reason: 'FREE_NO_COUNTER' },
  });
}

const guestsOf = (req: Pick<VenueOfferRequest, 'pax'>) => Math.max(0, Math.floor(Number(req.pax) || 0));

/** The pod's spots ARE the booking's most guests: at least one, and no more than the space holds. */
function assertGuestsFit(venue: Venue, space: string, pax: number) {
  if (pax < 1) fail('BAD_USER_INPUT', 'Pick how many guests are coming');
  const capacity = spaceCapacity(venue, space);
  if (capacity > 0 && pax > capacity) fail('BAD_USER_INPUT', `This space holds ${capacity} people — pick ${capacity} spots or fewer`);
}

/** The window must be open at the venue and free of other bookings (the pod's own excepted). */
async function assertWindowFree(
  venue: Venue,
  venueId: string,
  space: string,
  window: { start: Date; end: Date },
  opts: { session?: ClientSession; ignore?: string | HoldRef } = {}
) {
  const busy = await busyWindows(
    venueId,
    space,
    new Date(window.start.getTime() - DAY_MS),
    new Date(window.end.getTime() + DAY_MS),
    opts.session,
    opts.ignore
  );
  const check = checkBookable(
    { pricing: pricingOf(venue), settings: venue.settings, busy, now: new Date(), timeZone: getAppTimeZone() },
    window.start,
    window.end
  );
  if (!check.ok) fail('CONFLICT', check.message);
}

/** Terms priced at both ends of the guests, with the venue charges they were priced on. */
async function pricedProposal(
  venue: Venue,
  venueId: string,
  terms: VenueOfferTerms,
  window: { start: Date; end: Date },
  guests: { pax: number; pets: boolean; min: number },
  basis: PricingBasis = {}
): Promise<{ quote: OfferQuote; quote_min: OfferQuote; charges: OfferCharges }> {
  const rates = await moneyRates(venueId, basis.hostUserId);
  const charges = pricingOf(venue);
  const result = quoteProposal(
    charges,
    terms,
    {
      start: window.start,
      end: window.end,
      pax: guests.pax,
      pets: guests.pets,
      commissionPct: rates.commissionPct,
      gstPct: rates.gstPct,
      gstInclusive: basis.inclusion?.gst_inclusive ?? rates.gstInclusive,
      commissionInclusive: basis.inclusion?.commission_inclusive ?? rates.commissionInclusive,
      timeZone: getAppTimeZone(),
    },
    guests.min
  );
  if (!result.ok) fail('BAD_USER_INPUT', result.message);
  const ok = result as Extract<typeof result, { ok: true }>;
  const at = new Date();
  return { quote: { ...ok.quote, confirmed_at: at }, quote_min: { ...ok.quote_min, confirmed_at: at }, charges: frozenCharges(charges) };
}

/**
 * An offer for a window of this venue, checked against what is booked now and
 * priced: the terms are sound, the guests fit the space, the venue is open then
 * and the time is free (the holder's own hold excepted). Run it inside the lock
 * transaction to write a hold on it; outside, for a preview. A minimum, points
 * and a note ride along only when the request carries them (Create Pod and
 * resubmit do; Auto Pods, Pod Requests and change requests settle as before).
 */
export async function checkAndPrice(
  venue: Venue,
  venueId: string,
  req: VenueOfferRequest,
  opts: { session?: ClientSession; ignore?: string | HoldRef; allowFree?: boolean; hostUserId?: string | null } = {}
): Promise<PricedOffer> {
  assertTerms(req, opts.allowFree);
  const space = (req.space_label ?? '').trim();
  const pax = guestsOf(req);
  assertGuestsFit(venue, space, pax);
  const window = parseWindow(req);
  await assertWindowFree(venue, venueId, space, window, opts);
  const min = Number(req.min_guests) > 0 ? cleanMinGuests(req.min_guests, pax) : 0;
  const offerings = cleanOfferings(req.offerings, false);
  const note = cleanOfferNote(req.note);
  const priced = await pricedProposal(venue, venueId, req, window, { pax, pets: !!req.pets, min }, { hostUserId: opts.hostUserId });
  return { ...priced, start: window.start, end: window.end, space, pax, min_guests: min, offerings, note };
}

/**
 * The fewest guests a host's opening offer is paid for — the venue's own
 * minimum, else the platform's, never more than the space holds — or
 * BELOW_VENUE_MINIMUM when the spots are fewer. Create Pod's live quote and the
 * offer it then sends read this one number.
 */
export async function openingMinimum(
  venue: SpaceVenue & Parameters<typeof venueOfferSettingsOf>[0],
  req: Pick<VenueOfferRequest, 'space_label' | 'pax'>
): Promise<number> {
  const { min_guests } = await venueOfferSettingsOf(venue);
  return openingMinGuests(min_guests, guestsOf(req), spaceCapacity(venue, (req.space_label ?? '').trim()));
}

/** An approved, active venue, or BAD_USER_INPUT. */
export async function loadBookableVenue(venueId: string, session?: ClientSession) {
  const venue = await loadVenue(venueId, session);
  if (venue.status !== 'APPROVED' || !venue.is_active) fail('BAD_USER_INPUT', 'Select an approved venue');
  return venue;
}

export const refuse = (code: string, message: string) => new GraphQLError(message, { extensions: { code } });

/** A booking with an offer on it — what every move below works on. */
export type OfferSlot = IVenueSlot & { offer: VenueOffer };

async function loadSlot(slotId: string) {
  if (!Types.ObjectId.isValid(slotId)) throw refuse('BAD_USER_INPUT', 'Invalid booking');
  const slot = await VenueSlotModel.findById(slotId);
  if (!slot) throw refuse('NOT_FOUND', 'Booking not found');
  return slot;
}

/** The booking's offer, still waiting on an answer, or why it cannot be answered. */
export function pendingOffer(slot: IVenueSlot, statuses: readonly VenueOffer['status'][]): OfferSlot {
  const offer = slot.offer;
  if (slot.status !== 'PENDING' || !offer || !statuses.includes(offer.status)) {
    throw refuse('BAD_REQUEST', 'This booking has no offer to answer');
  }
  if (slot.start_at.getTime() <= Date.now()) {
    throw refuse('BAD_REQUEST', 'This booking has already started and can no longer be answered');
  }
  assertOfferOpen(offer);
  return Object.assign(slot, { offer });
}

/** A pending offer its venue's owner is answering: theirs, still open, not yet started. */
async function venueAnswering(userId: string, slotId: string): Promise<OfferSlot> {
  const slot = await loadSlot(slotId);
  if (String(slot.owner_user_id) !== String(userId)) throw refuse('FORBIDDEN', 'Not your venue');
  // The venue answers the host's terms, and may revise its own counter while the host has not answered it.
  return pendingOffer(slot, ['SENT', 'COUNTERED']);
}

/** The pending offer of a pod its host is answering: theirs, and the venue's terms waiting on them. */
async function countered(userId: string, podId: string): Promise<OfferSlot> {
  if (!Types.ObjectId.isValid(podId)) throw refuse('BAD_USER_INPUT', 'Invalid pod');
  const pod = await PodModel.findById(podId).select('pod_hosts_id pod_title');
  if (!pod) throw refuse('NOT_FOUND', 'Pod not found');
  if (!(pod.pod_hosts_id ?? []).map(String).includes(String(userId))) throw refuse('FORBIDDEN', 'Only the pod host can answer this offer');
  const slot = await VenueSlotModel.findOne({ booked_by_pod_id: new Types.ObjectId(podId), status: 'PENDING', 'offer.status': 'COUNTERED' });
  if (!slot) throw refuse('BAD_REQUEST', 'There is no counter offer waiting for you on this pod');
  return pendingOffer(slot, ['COUNTERED']);
}

/** A move's terms priced: always with its fewest-guests price and the charges it was priced on. */
export type PricedProposal = VenueOfferProposal & { quote_min: OfferQuote; charges: OfferCharges };

/**
 * A move's terms, priced for the booking's own window and guests with the
 * venue's charges as they are now. A minimum or points left out are carried
 * over from the terms being answered; the note is the mover's own.
 */
export async function pricedMove(
  slot: OfferSlot,
  terms: VenueOfferMoveTerms,
  note: string | null | undefined,
  by: VenueOfferParty
): Promise<PricedProposal> {
  assertCounterable(slot.offer);
  assertTerms(terms);
  const offer = slot.offer;
  const answering = currentTerms(offer);
  const min = cleanMinGuests(terms.min_guests ?? (answering.min_guests || offer.pax), offer.pax);
  const offerings = terms.offerings ? cleanOfferings(terms.offerings, false) : [...(answering.offerings ?? [])];
  const text = cleanOfferNote(note);
  const images = cleanOfferImages(terms.images);
  const venue = await loadVenue(String(slot.venue_id));
  // A host's counter is held to the venue's minimums like their opening offer; the venue's own is its choice.
  if (by === 'HOST') await assertHostMinGuestsMeetVenue(venue, min, offer.pax, spaceCapacity(venue, slot.space_label ?? ''));
  // A counter is priced with the switches the offer opened with, whatever either side changes meanwhile.
  const priced = await pricedProposal(
    venue,
    String(slot.venue_id),
    terms,
    { start: slot.start_at, end: slot.end_at },
    { pax: offer.pax, pets: offer.pets, min },
    { inclusion: inclusionOf(offer.quote) }
  );
  if (by === 'HOST') assertHostPriceMeetsVenue(venue, terms, priced.quote_min);
  return { model: terms.model, rate: terms.rate, ...priced, min_guests: min, offerings, note: text, images };
}

/** When the side being answered must reply by: the venue's response time, never past the start. */
async function deadlineFor(slot: IVenueSlot): Promise<Date> {
  const venue = await loadVenue(String(slot.venue_id));
  return answerDeadline((await venueOfferSettingsOf(venue)).response_hours, slot.start_at);
}

/** The host's terms as `$set` paths on the offer: a counter-back, its edit, or the terms a withdrawal puts back. */
export const hostTermsSet = (p: VenueOfferHostTerms) => ({
  'offer.model': p.model,
  'offer.rate': p.rate,
  'offer.quote': p.quote,
  'offer.quote_min': p.quote_min,
  'offer.charges': p.charges,
  'offer.min_guests': p.min_guests,
  'offer.offerings': p.offerings,
  'offer.note': p.note,
  'offer.images': p.images ?? [],
});

/** Where the offer stands now, as plain values — what withdrawing the counter about to be made puts back. */
function priorOf(slot: OfferSlot): VenueOfferPrior {
  const offer = (slot.toObject() as { offer: VenueOffer }).offer;
  return {
    status: offer.status,
    round: offer.round,
    expires_at: offer.expires_at ?? null,
    counter: offer.counter ?? null,
    host: {
      model: offer.model,
      rate: offer.rate,
      quote: offer.quote,
      quote_min: offer.quote_min ?? null,
      charges: offer.charges ?? null,
      min_guests: offer.min_guests ?? 0,
      offerings: offer.offerings ?? [],
      note: offer.note ?? '',
      images: offer.images ?? [],
    },
  };
}

export const historyOf = (by: 'HOST' | 'VENUE', p: VenueOfferProposal, at: Date) => ({
  by,
  action: 'COUNTER' as const,
  model: p.model,
  rate: p.rate,
  total: p.quote.total,
  min_guests: p.min_guests,
  note: p.note,
  at,
});

/** The pod a booking is for, and its lead host — who a host-side line is posted as by default. */
export async function podOf(
  slot: IVenueSlot
): Promise<{ podId: string; podTitle: string; leadHostId: string; hostIds: string[] } | null> {
  const podId = slot.booked_by_pod_id ?? slot.decided_pod_id;
  if (!podId) return null;
  const pod = await PodModel.findById(podId).select('pod_title pod_hosts_id').lean();
  const hostIds = (pod?.pod_hosts_id ?? []).map(String);
  return { podId: String(podId), podTitle: pod?.pod_title ?? '', leadHostId: hostIds[0] ?? '', hostIds };
}

/**
 * After the venue's counter landed: the line in the chat, and every host told
 * in the app, by email and on WhatsApp. Fire-and-forget from the move.
 */
async function announceVenueCounter(slot: IVenueSlot, terms: VenueOfferProposal) {
  // The host answers now: the venue's reminders and countdown stop.
  await closeVenueRequestPush(slot._id);
  const pod = await podOf(slot);
  if (!pod || !slot.offer) return;
  const move = { event: 'COUNTER' as const, by: 'VENUE' as const, round: slot.offer.round, expiresAt: slot.offer.expires_at };
  const text = await postOfferLine({ podId: pod.podId, slot, terms, side: 'VENUE', hostId: pod.leadHostId, move });
  await inAppOfferNote(pod.hostIds, 'The venue sent a counter offer', text, pod.podId);
  await tellHostsOfCounter({ slot, podId: pod.podId, terms, round: slot.offer.round });
}

/**
 * A host's offer the venue accepted by itself (auto-accept): the offer and the
 * venue's acceptance in the chat, and both sides told in the app — the venue
 * that nobody had to press accept, the host that their pod is live.
 */
async function announceAutoAccepted(slot: IVenueSlot) {
  const pod = await podOf(slot);
  if (!pod || !slot.offer) return;
  const terms = currentTerms(slot.offer);
  const round = slot.offer.round;
  await postOfferLine({ podId: pod.podId, slot, terms, side: 'HOST', hostId: pod.leadHostId, move: { event: 'OFFER', by: 'HOST', round, expiresAt: null } });
  const text = await postOfferLine({
    podId: pod.podId,
    slot,
    terms,
    side: 'VENUE',
    hostId: pod.leadHostId,
    move: { event: 'ACCEPTED', by: 'VENUE', round, expiresAt: null },
  });
  await inAppOfferNote([slot.owner_user_id], 'Offer accepted automatically', text, pod.podId);
  await inAppOfferNote(pod.hostIds, 'The venue accepted your offer — your pod is live', text, pod.podId);
}

/** After a host's offer or counter landed: the line in the chat and the venue told. */
async function announceHostTerms(slot: IVenueSlot, terms: VenueOfferProposal, event: 'OFFER' | 'COUNTER', hostId?: string | null) {
  const pod = await podOf(slot);
  if (!pod || !slot.offer) return;
  const mover = hostId || pod.leadHostId;
  const move = { event, by: 'HOST' as const, round: slot.offer.round, expiresAt: slot.offer.expires_at };
  const text = await postOfferLine({ podId: pod.podId, slot, terms, side: 'HOST', hostId: mover, move });
  const title = event === 'OFFER' ? 'New booking offer' : 'The host countered your terms';
  // The venue's push is the request's own countdown notification, so the inbox note sends none.
  await inAppOfferNote([slot.owner_user_id], title, text, pod.podId, { silent: true });
  await startVenueRequestPush(slot, { podTitle: pod.podTitle, linkUrl: `/venue-chat/${pod.podId}` });
  await tellVenueOfOffer({ slot, podId: pod.podId, terms, round: slot.offer.round, actorHostId: mover });
}

/** A move's announcement failed after the move itself landed: logged, never thrown. */
const announceFailed = (what: string) => (error: unknown) => logs.server.error('venueOffer', what, { error });

export const venueOfferService = {
  /**
   * The offer checked and priced, before anything is written: the venue is
   * approved and open then, the guests fit the space, the terms are sound.
   * `ignore` lets a pod moving its booking ignore the booking it leaves. See
   * OfferCheckOptions for how a host's opening offer differs from the flows
   * whose terms the venue names itself.
   */
  async prepare(venueId: string, req: VenueOfferRequest, ignore?: string | HoldRef, opts: OfferCheckOptions = {}) {
    const venue = await loadBookableVenue(venueId);
    const fixed = freeRateFixed(req);
    const request = opts.atVenueMinimum ? { ...fixed, min_guests: await openingMinimum(venue, fixed) } : fixed;
    const priced = await checkAndPrice(venue, venueId, request, { ignore, allowFree: opts.allowFree, hostUserId: opts.hostUserId });
    if (opts.hostTerms) assertHostPriceMeetsVenue(venue, request, priced.quote_min);
    return { ...priced, ownerUserId: String(venue.owner_user_id) };
  },

  /** Create Pod's live price: the breakdown at both ends of the guests, or why the offer cannot be sent (never throws for that). */
  async preview(venueId: string, req: VenueOfferRequest, ignore?: string | HoldRef, opts: OfferCheckOptions = {}) {
    try {
      const prepared = await this.prepare(venueId, req, ignore, opts);
      const { quote, quote_min } = prepared;
      return {
        ok: true,
        message: null,
        reason: null,
        quote: { ...quote, confirmed_at: null },
        quote_min: { ...quote_min, confirmed_at: null },
        payout: await createPodPayout(venueId, req, prepared, opts),
      };
    } catch (error) {
      if (error instanceof GraphQLError) return refusalOf(error);
      throw error;
    }
  },

  /**
   * Holds the window for the pod, atomically — the same lock-row transaction
   * the venue's calendar has always been guarded by, so two pods can never
   * hold one time. Another partner's venue gets a PENDING offer; the host's
   * own venue is confirmed at once with the quote frozen, and so is a venue
   * that accepts offers meeting its minimums by itself (`autoAccept`, checked
   * again inside the lock). A FREE offer needs its checked justification; on a
   * free pod (`freePod`) neither side counters.
   */
  async place(
    podId: string,
    venueId: string,
    req: VenueOfferRequest,
    own: boolean,
    free: { freePod?: boolean; justification?: FreeJustification | null; hostUserId?: string | null; autoAccept?: boolean } = {}
  ): Promise<IVenueSlot> {
    const request = freeRateFixed(req);
    const allowFree = !!free.justification;
    const hostUserId = free.hostUserId ?? null;
    const autoAccept = !own && !!free.autoAccept;
    const agreed = own || autoAccept;
    const slot = await holdWindow({
      venueId,
      req: request,
      holder: { field: 'booked_by_pod_id', id: podId },
      status: agreed ? 'BOOKED' : 'PENDING',
      offerStatus: agreed ? 'ACCEPTED' : 'SENT',
      proposedBy: 'HOST',
      agreed,
      freePod: !!free.freePod,
      freeJustification: request.model === FREE_OFFER_MODEL ? (free.justification ?? null) : null,
      priceInLock: async (venue, session) => {
        const priced = await checkAndPrice(venue, venueId, request, { session, ignore: podId, allowFree, hostUserId });
        if (autoAccept) assertVenueStillAutoAccepts(venue, request, priced.quote_min);
        return priced;
      },
    });
    logs.server.info('venueOffer', 'place', {
      pod_id: podId,
      venue_id: venueId,
      own,
      auto_accept: autoAccept,
      model: request.model,
      free_pod: !!free.freePod,
      total: slot.offer?.quote.total ?? null,
    });
    return slot;
  },

  /**
   * A new offer is on the venue's table: posted to the chat and told to the
   * venue. Called once the pod points at its hold; never throws.
   */
  announcePlaced(slot: IVenueSlot) {
    if (!slot.offer) return;
    if (slot.offer.status === 'ACCEPTED') {
      announceAutoAccepted(slot).catch(announceFailed('announceAutoAccepted'));
      return;
    }
    announceHostTerms(slot, currentTerms(slot.offer), 'OFFER').catch(announceFailed('announcePlaced'));
  },

  /** The venue's counter priced before it is sent — exactly what `counter` would freeze. Never throws for a refusal. */
  async counterPreview(userId: string, slotId: string, terms: VenueOfferMoveTerms) {
    const answering = () => venueAnswering(userId, slotId);
    return previewOf(
      async () => pricedMove(await answering(), terms, '', 'VENUE'),
      async (priced) => payoutOn(await answering(), priced, 'VENUE', null)
    );
  },

  /** A host's counter-back priced before it is sent, with the host's payout on it. Never throws for a refusal. */
  async hostCounterPreview(userId: string, podId: string, terms: VenueOfferMoveTerms, podTerms?: PodTermsInput | null) {
    const answering = () => countered(userId, podId);
    return previewOf(
      async () => pricedMove(await answering(), terms, '', 'HOST'),
      async (priced) => payoutOn(await answering(), priced, 'HOST', podTerms)
    );
  },

  /**
   * What accepting the venue's counter pays the host, with the ticket and
   * minimum they would accept it on — or why it cannot be accepted (the same
   * rules the accept holds). Never throws for a refusal.
   */
  async hostAcceptPreview(userId: string, podId: string, podTerms?: PodTermsInput | null) {
    try {
      const slot = await countered(userId, podId);
      const pod = await loadTermsPod(podId);
      const terms = currentTerms(slot.offer);
      const payout = await holdHostTerms(pod, slot, terms, podTermsAfter(pod, podTerms), { minBusiness: false });
      return { ok: true, message: null, reason: null, payout: payout ? payoutView(payout, 'HOST') : null };
    } catch (error) {
      if (error instanceof GraphQLError) return { ...refusalOf(error), payout: null };
      throw error;
    }
  },

  /** The venue answers the host's terms with its own; the host then accepts, rejects or counters back. */
  async counter(userId: string, slotId: string, terms: VenueOfferMoveTerms, note?: string | null, round?: number | null) {
    const slot = await venueAnswering(userId, slotId);
    const offer = slot.offer;
    assertRound(offer, round);
    await assertCounterLeft(offer, 'VENUE');
    const proposal = await pricedMove(slot, terms, note, 'VENUE');
    const at = new Date();
    const updated = await VenueSlotModel.findOneAndUpdate(
      asRead(slot),
      {
        $set: {
          'offer.counter': { ...proposal, at },
          'offer.status': 'COUNTERED',
          'offer.expires_at': await deadlineFor(slot),
          'offer.move': nextMove(offer),
          'offer.prior': priorOf(slot),
        },
        $inc: { 'offer.round': 1 },
        $push: { 'offer.history': historyOf('VENUE', proposal, at) },
      },
      { new: true }
    );
    if (!updated) throw staleOffer();
    announceVenueCounter(updated, proposal).catch(announceFailed('announceVenueCounter'));
    logs.server.info('venueOffer', 'counter', { slot_id: slotId, round: updated.offer?.round, total: proposal.quote.total });
    return viewOf(updated);
  },

  /** The host answers the venue's counter with terms of their own; the venue answers next. */
  async hostCounter(
    userId: string,
    podId: string,
    terms: VenueOfferMoveTerms,
    note?: string | null,
    round?: number | null,
    podTerms?: PodTermsInput | null
  ) {
    const slot = await countered(userId, podId);
    const offer = slot.offer;
    assertRound(offer, round);
    await assertCounterLeft(offer, 'HOST');
    const proposal = await pricedMove(slot, terms, note, 'HOST');
    // The host's own terms, with the ticket and minimum they send them on, hold like Create Pod's.
    const pod = await loadTermsPod(podId);
    const after = podTermsAfter(pod, podTerms);
    await holdHostTerms(pod, slot, proposal, after, { minBusiness: true });
    const at = new Date();
    const updated = await VenueSlotModel.findOneAndUpdate(
      asRead(slot),
      {
        $set: {
          ...hostTermsSet(proposal),
          // The venue's counter has been answered: the host's terms are the ones on the table.
          'offer.counter': null,
          'offer.status': 'SENT',
          'offer.expires_at': await deadlineFor(slot),
          'offer.move': nextMove(offer),
          'offer.prior': priorOf(slot),
        },
        $inc: { 'offer.round': 1 },
        $push: { 'offer.history': historyOf('HOST', proposal, at) },
      },
      { new: true }
    );
    if (!updated) throw staleOffer();
    await savePodTerms(podId, after.set);
    announceHostTerms(updated, proposal, 'COUNTER', String(userId)).catch(announceFailed('announceHostCounter'));
    logs.server.info('venueOffer', 'hostCounter', { pod_id: podId, round: updated.offer?.round, total: proposal.quote.total });
    return viewOf(updated);
  },

  /** The host takes the venue's counter: the booking is confirmed at those terms and the pod goes live. */
  async hostAccept(userId: string, podId: string, round?: number | null, podTerms?: PodTermsInput | null) {
    const slot = await countered(userId, podId);
    assertRound(slot.offer, round);
    // Never accepted into a loss: a full pod covers the venue's counter and the host earns at the minimum.
    const pod = await loadTermsPod(podId);
    const after = podTermsAfter(pod, podTerms);
    await holdHostTerms(pod, slot, currentTerms(slot.offer), after, { minBusiness: false });
    await savePodTerms(podId, after.set);
    await applyApproval(slot, { source: 'HOST', actorUserId: String(userId), note: "Host accepted the venue's counter offer" });
    return viewOf(slot);
  },

  /** The host turns the venue's counter down: the hold goes and the pod is venue-declined (editable, resubmittable). */
  async hostReject(userId: string, podId: string, reason?: string | null, round?: number | null) {
    const slot = await countered(userId, podId);
    assertRound(slot.offer, round);
    await applyDecline(slot, String(reason ?? ''), {
      source: 'HOST',
      actorUserId: String(userId),
      fallbackNote: "Host declined the venue's counter offer",
    });
    return true;
  },

  /** A pod's venue offer, for its hosts and the venue's owner. Null when the pod has none. */
  async forPod(userId: string, podId: string) {
    if (!Types.ObjectId.isValid(podId)) throw refuse('BAD_USER_INPUT', 'Invalid pod');
    const pod = await PodModel.findById(podId).select('pod_hosts_id venue_slot_id').lean();
    if (!pod) throw refuse('NOT_FOUND', 'Pod not found');
    const slot = await VenueSlotModel.findOne({
      $or: [{ _id: pod.venue_slot_id ?? null }, { booked_by_pod_id: new Types.ObjectId(podId) }],
      offer: { $ne: null },
    });
    if (!slot) return null;
    const isHost = (pod.pod_hosts_id ?? []).map(String).includes(String(userId));
    if (!isHost && String(slot.owner_user_id) !== String(userId)) throw refuse('FORBIDDEN', 'Not your pod');
    return offerView(slot);
  },
};

/** Create Pod's payout preview for the host: at the pod's minimum and full, on the offer as priced. Null without pod terms or for a free booking. */
async function createPodPayout(
  venueId: string,
  req: VenueOfferRequest,
  prepared: PricedOffer,
  opts: OfferCheckOptions
): Promise<PayoutView | null> {
  const ticket = Math.max(0, Number(opts.podTerms?.ticket_price) || 0);
  if (!opts.podTerms || ticket <= 0 || req.model === FREE_OFFER_MODEL || opts.podTerms.pod_type === 'FREE') return null;
  const { bookingPayout, cleanMinPaidGuests } = await import('./venueOffer.payout');
  const { discountForNextPod } = await import('@modules/engagement/commissionOffer/commissionOffer.live');
  const hostUserId = opts.payoutHostId ?? opts.hostUserId ?? null;
  const payout = await bookingPayout(
    { model: req.model, rate: Number(req.rate), min_guests: prepared.min_guests, charges: prepared.charges, quote: prepared.quote },
    {
      hostUserId,
      venueId,
      window: { start: prepared.start, end: prepared.end },
      pets: !!req.pets,
      spots: prepared.pax,
      discount: await discountForNextPod({ hostUserIds: hostUserId ? [hostUserId] : [], venueId }),
    },
    { ticket_price: ticket, min_paid_guests: cleanMinPaidGuests(opts.podTerms.min_paid_guests, prepared.pax) ?? 0 }
  );
  return payoutView(payout, 'HOST');
}

/** One side's payout on priced terms, with the host's pod terms laid over the stored ones. */
async function payoutOn(slot: OfferSlot, terms: VenueOfferProposal, side: VenueOfferParty, podTerms: PodTermsInput | null | undefined) {
  const podId = slot.booked_by_pod_id ?? slot.decided_pod_id;
  if (!podId) return null;
  const pod = await loadTermsPod(String(podId));
  const payout = await previewPayout(pod, slot, terms, podTermsAfter(pod, podTerms));
  return payout ? payoutView(payout, side) : null;
}

/** A booking's offer view, for a mutation that promises one. */
export function viewOf(slot: IVenueSlot) {
  const view = offerView(slot);
  if (!view) throw refuse('NOT_FOUND', 'Booking not found');
  return view;
}

/** A move priced for its preview: the breakdown at both ends, or why it cannot be sent. Never throws for a refusal. */
export async function previewOf(price: () => Promise<PricedProposal>, payout?: (priced: PricedProposal) => Promise<PayoutView | null>) {
  try {
    const priced = await price();
    return {
      ok: true,
      message: null,
      reason: null,
      quote: { ...priced.quote, confirmed_at: null },
      quote_min: { ...priced.quote_min, confirmed_at: null },
      // The caller's own take-home on these terms, at the pod's minimum and full; the other side's never leaves.
      payout: payout ? await payout(priced) : null,
    };
  } catch (error) {
    if (error instanceof GraphQLError) return refusalOf(error);
    throw error;
  }
}

/** A refused preview: the message, and the reason when the server names one (BELOW_MIN_SPEND, …). */
function refusalOf(error: GraphQLError) {
  const reason = error.extensions?.reason;
  return { ok: false, message: error.message, reason: typeof reason === 'string' ? reason : null, quote: null, quote_min: null, payout: null };
}
