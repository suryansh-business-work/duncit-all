/**
 * Telling the members of a campaign about it: email, WhatsApp and the in-app
 * row (with push), once each.
 *
 * Every member carries the state of its own three messages, so a send that
 * stopped half way picks up where it was and nobody is told twice. A member is
 * claimed before anything goes out, so the sender that runs on publish and the
 * scheduler's sweep can never both message them. A venue owner with several
 * venues on one campaign gets one message naming them all.
 *
 * The WhatsApp templates are created and approved in the Communications portal
 * (the campaigns named in wa-events.ts); until then that channel fails and is
 * retried, and the other two still reach everybody.
 */
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { getUrlConfigs } from '@config/url-configs';
import { startClusterJob } from '@utils/clusterJob';
import { appDateTime } from '@utils/app-time';
import { escapeHtml } from '@utils/html';
import { trimTrailingSlash } from '@utils/url';
import { notificationService } from '@modules/engagement/notification/notification.service';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { notifyEvent, type NotifyOutcome } from '@services/notify/notify.service';
import { loadNotifyRecipients, recipientName, type NotifyUser } from '@services/notify/notify.recipients';
import { CommissionOfferMemberModel, CommissionOfferModel, type ICommissionOffer, type ICommissionOfferMember, type MessageState } from './commissionOffer.model';
import { benefitText, podsText } from './commissionOffer.copy';
import { reconcileSettledOffers } from './commissionOffer.reconcile';
import type { BeneficiaryKind } from './commissionOffer.rules';

const MAX_ATTEMPTS = 5;
/** A claim older than this belongs to a sender that died; the next one takes it. */
const CLAIM_TTL_MS = 15 * 60_000;
/** Members one run messages; the next sweep takes the rest. */
const RUN_LIMIT = 500;
const FIRST_SWEEP_DELAY_MS = 3 * 60_000;
const SWEEP_INTERVAL_MS = 15 * 60_000;

/** Where each side uses the offer, as an in-app path (mWeb and the app share them). */
const STUDIO_PATH: Record<BeneficiaryKind, string> = { HOST: '/create-pod', VENUE: '/venues/manage' };

interface Group {
  kind: BeneficiaryKind;
  userId: string;
  members: ICommissionOfferMember[];
}

/** One message per person and side: their members, oldest first. */
function groupMembers(members: readonly ICommissionOfferMember[]): Group[] {
  const groups = new Map<string, Group>();
  for (const member of members) {
    const key = `${member.kind}:${String(member.user_id)}`;
    const group = groups.get(key) ?? { kind: member.kind, userId: String(member.user_id), members: [] };
    group.members.push(member);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** Take up to RUN_LIMIT members whose messages are still to go out. */
async function claimMembers(offerId: Types.ObjectId): Promise<ICommissionOfferMember[]> {
  const waiting = await CommissionOfferMemberModel.find({
    offer_id: offerId,
    status: 'ACTIVE',
    messaged_at: null,
    message_attempts: { $lt: MAX_ATTEMPTS },
    $or: [{ message_claimed_at: null }, { message_claimed_at: { $lt: new Date(Date.now() - CLAIM_TTL_MS) } }],
  })
    .sort({ _id: 1 })
    .limit(RUN_LIMIT)
    .lean<ICommissionOfferMember[]>();
  const claimed: ICommissionOfferMember[] = [];
  for (const member of waiting) {
    // eslint-disable-next-line no-await-in-loop -- each claim is its own conditional write
    const taken = await CommissionOfferMemberModel.updateOne(
      { _id: member._id, messaged_at: null, message_claimed_at: member.message_claimed_at },
      { $set: { message_claimed_at: new Date() }, $inc: { message_attempts: 1 } }
    );
    if (taken.modifiedCount === 1) claimed.push(member);
  }
  return claimed;
}

/** What each leg came to, in the member's own terms. */
function outcomeStates(outcome: NotifyOutcome, hasEmail: boolean): { email: MessageState; whatsapp: MessageState } {
  // A repeat of a message already delivered is the delivery, not a failure.
  const repeated = outcome.wa.status === 'SKIPPED' && outcome.wa.reason === 'Already sent';
  let whatsapp: MessageState = 'FAILED';
  if (outcome.wa.status === 'SENT' || repeated) whatsapp = 'SENT';
  else if (outcome.wa.status === 'SKIPPED') whatsapp = 'SKIPPED';
  return { email: emailState(outcome.mail, hasEmail), whatsapp };
}

function emailState(mail: NotifyOutcome['mail'], hasEmail: boolean): MessageState {
  if (!hasEmail) return 'SKIPPED';
  // The funnel answers null for an address it has already emailed this to.
  if (!mail || mail.accepted.length > 0) return 'SENT';
  return mail.skipped ? 'SKIPPED' : 'FAILED';
}

async function sendInApp(offer: ICommissionOffer, group: Group): Promise<MessageState> {
  if (group.members.every((m) => m.in_app_state === 'SENT')) return 'SENT';
  try {
    await notificationService.create({
      scope: 'USER',
      target_user_ids: [group.userId],
      title: offer.name,
      body: `${benefitText(offer)} on ${podsText(offer.pods_per_member, group.kind)}, until ${appDateTime(offer.ends_at)}.`,
      link_url: STUDIO_PATH[group.kind],
      silent: false,
    });
    return 'SENT';
  } catch (error) {
    logs.server.warn('commissionOffer', 'inApp', { error, user_id: group.userId });
    return 'FAILED';
  }
}

interface SendFacts {
  venueNames: string;
  user: NotifyUser | undefined;
  link: string;
}

/** The two external legs, through the one funnel. The event key is written out
 * at each call: the WhatsApp gate resolves it from the source. */
function sendExternal(offer: ICommissionOffer, group: Group, facts: SendFacts): Promise<NotifyOutcome> {
  const name = recipientName(facts.user);
  const benefit = benefitText(offer);
  const pods = podsText(offer.pods_per_member, group.kind);
  const starts = appDateTime(offer.starts_at);
  const ends = appDateTime(offer.ends_at);
  const done = (channel: 'email_state' | 'whatsapp_state') => group.members.every((m) => m[channel] === 'SENT');
  const shared = {
    // The oldest member of the group: the same on every retry of it.
    entityId: String(group.members[0]._id),
    user: facts.user ?? null,
    name,
    vars: { description: escapeHtml(offer.description || offer.name) },
    skip: {
      email: !offer.notify_email || done('email_state'),
      whatsapp: !offer.notify_whatsapp || done('whatsapp_state'),
    },
  };
  if (group.kind === 'HOST') {
    return notifyEvent({
      ...shared,
      event: 'HOST_COMMISSION_OFFER',
      params: [name, offer.name, benefit, pods, starts, ends, facts.link],
    });
  }
  return notifyEvent({
    ...shared,
    event: 'VENUE_COMMISSION_OFFER',
    params: [name, facts.venueNames, offer.name, benefit, pods, starts, ends, facts.link],
  });
}

/** A channel the campaign switched off is skipped; one already delivered stays delivered. */
function finalStates(offer: ICommissionOffer, group: Group, sent: { email: MessageState; whatsapp: MessageState }) {
  const stays = (channel: 'email_state' | 'whatsapp_state') => group.members.every((m) => m[channel] === 'SENT');
  const pick = (on: boolean, delivered: boolean, state: MessageState): MessageState => {
    if (delivered) return 'SENT';
    return on ? state : 'SKIPPED';
  };
  return {
    email_state: pick(offer.notify_email, stays('email_state'), sent.email),
    whatsapp_state: pick(offer.notify_whatsapp, stays('whatsapp_state'), sent.whatsapp),
  };
}

async function messageGroup(offer: ICommissionOffer, group: Group, facts: SendFacts): Promise<void> {
  const ids = group.members.map((m) => m._id);
  const in_app_state = await sendInApp(offer, group);
  const outcome = await sendExternal(offer, group, facts);
  const states = {
    in_app_state,
    ...finalStates(offer, group, outcomeStates(outcome, !!facts.user?.auth?.email)),
  };
  const finished = Object.values(states).every((state) => state !== 'FAILED');
  const reasons = [states.whatsapp_state === 'FAILED' ? outcome.wa.reason : '', states.email_state === 'FAILED' ? (outcome.mail?.reason ?? '') : ''];
  await CommissionOfferMemberModel.updateMany(
    { _id: { $in: ids } },
    {
      $set: {
        ...states,
        message_error: reasons.filter(Boolean).join(' · ').slice(0, 500),
        messaged_at: finished ? new Date() : null,
      },
    }
  );
}

async function venueNames(members: readonly ICommissionOfferMember[]): Promise<Map<string, string>> {
  const ids = members.map((m) => m.venue_id).filter((id): id is Types.ObjectId => !!id);
  if (ids.length === 0) return new Map();
  const venues = await VenueModel.find({ _id: { $in: ids } }).select('venue_name').lean();
  return new Map(venues.map((venue) => [String(venue._id), venue.venue_name ?? '']));
}

/** Sends what one campaign still owes its members. Never throws. */
export async function dispatchOfferMessages(offerId: string | Types.ObjectId): Promise<number> {
  try {
    const offer = await CommissionOfferModel.findById(offerId);
    if (!offer || offer.status !== 'ACTIVE' || offer.ends_at < new Date()) return 0;
    const members = await claimMembers(offer._id as Types.ObjectId);
    if (members.length === 0) return 0;
    const [users, names, { appUrl }] = await Promise.all([
      loadNotifyRecipients(members.map((m) => m.user_id)),
      venueNames(members),
      getUrlConfigs(),
    ]);
    for (const group of groupMembers(members)) {
      const facts: SendFacts = {
        user: users.get(group.userId),
        venueNames: group.members.map((m) => names.get(String(m.venue_id)) || 'your venue').join(', '),
        link: `${trimTrailingSlash(appUrl)}${STUDIO_PATH[group.kind]}`,
      };
      // eslint-disable-next-line no-await-in-loop -- one message at a time: WhatsApp rate-limits its campaign API
      await messageGroup(offer, group, facts).catch((error: unknown) =>
        logs.server.error('commissionOffer', 'message', { error, offer_id: String(offer._id), user_id: group.userId })
      );
    }
    return members.length;
  } catch (error) {
    logs.server.error('commissionOffer', 'dispatch', { error, offer_id: String(offerId) });
    return 0;
  }
}

/** Starts a send without holding the request that caused it. */
export function dispatchInBackground(offerId: string | Types.ObjectId): void {
  // dispatchOfferMessages answers every failure itself; this is only its last line.
  dispatchOfferMessages(offerId).catch((error: unknown) =>
    logs.server.error('commissionOffer', 'dispatchInBackground', { error, offer_id: String(offerId) })
  );
}

/** Every running or upcoming campaign's outstanding messages. */
export async function runOfferMessageSweep(): Promise<void> {
  const offers = await CommissionOfferModel.find({ status: 'ACTIVE', ends_at: { $gte: new Date() } }).select('_id').lean();
  for (const offer of offers) {
    // eslint-disable-next-line no-await-in-loop -- campaigns one after the other, for the same rate limit
    await dispatchOfferMessages(offer._id as Types.ObjectId);
  }
}

/** Messages still owed, and usage records a completion could not write. */
export function startCommissionOfferScheduler(): () => void {
  return startClusterJob({
    component: 'commissionOffer',
    operation: 'sweep',
    firstDelayMs: FIRST_SWEEP_DELAY_MS,
    intervalMs: SWEEP_INTERVAL_MS,
    run: async () => {
      await runOfferMessageSweep();
      await reconcileSettledOffers();
    },
  });
}
