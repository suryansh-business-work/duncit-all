import crypto from 'node:crypto';
import { GraphQLError } from 'graphql';
import { logs } from '@observability/log';
import { Types, type AnyKeys, type ClientSession } from 'mongoose';
import { PaymentReleaseModel, type IPaymentRelease, type PaymentReleaseKind } from './paymentRelease.model';
import { isFreePod, PodModel } from '@modules/pods/pod/pod.model';
import { POD_COMPLETE_LEAD_MINUTES, podCompletionOpen } from '@modules/pods/pod/pod.lifecycle';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { UserModel } from '@modules/access/user/user.model';
import { sendEmail } from '@services/email/email.service';
import { whatsappService } from '@modules/platform/whatsapp/whatsapp.service';
import { getFinanceSettings } from './finance.model';
import { payoutStatementPdf, releasePayout } from './payoutStatement';
import { withholdTax } from './taxDeduction.service';
import { isSellerPayoutHeld } from './sellerPayoutHold.error';
import {
  venueUsageOf,
  computePodSettlement,
  SETTLEMENT_ENGINE_VERSION,
  type PodSettlement,
} from './settlement.service';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { releaseOffersQuietly, settleOffersOfPod } from '@modules/engagement/commissionOffer/commissionOffer.usage';
import { appDate, appTime } from '@utils/app-time';
import { withTransaction } from '@utils/mongoTransaction';
import { announcePaymentReleases } from './finance.slack';

const releaseId = () => `rel_${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`;
/** One per Complete Pod submission — see `IPaymentRelease.batch_id`. Never a
 * 24-hex string, so it cannot be mistaken for the pod id legacy rows group by. */
const batchId = () => `set_${Date.now().toString(36)}${crypto.randomBytes(4).toString('hex')}`;

const mediaType = (url: string) => (/\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(url) ? 'VIDEO' : 'IMAGE');
const clean = (value: string | number | null | undefined) => String(value ?? '').trim();

/** A payout request about to be saved. */
type ReleaseRow = AnyKeys<IPaymentRelease>;
/** A request that still stands. One Finance turned down can be asked for again. */
const LIVE_STATUSES = ['PENDING', 'APPROVED'];

const conflict = (message: string) => new GraphQLError(message, { extensions: { code: 'CONFLICT' } });
const alreadySubmitted = () => conflict('This pod has already been submitted for completion');

export function toPub(doc: IPaymentRelease) {
  return {
    id: String(doc._id),
    release_id: doc.release_id,
    batch_id: doc.batch_id,
    kind: doc.kind,
    status: doc.status,
    pod_id: String(doc.pod_id),
    pod_title: doc.pod_title,
    venue_id: doc.venue_id ? String(doc.venue_id) : null,
    host_user_id: doc.host_user_id ? String(doc.host_user_id) : null,
    beneficiary_name: doc.beneficiary_name,
    beneficiary_email: doc.beneficiary_email,
    amount_requested: doc.amount_requested,
    bill_url: doc.bill_url,
    evidence_media: doc.evidence_media,
    notes: doc.notes,
    requested_by: doc.requested_by ? String(doc.requested_by) : null,
    requested_at: doc.requested_at.toISOString(),
    reviewed_by: doc.reviewed_by ? String(doc.reviewed_by) : null,
    reviewed_at: doc.reviewed_at ? doc.reviewed_at.toISOString() : null,
    approval_type: doc.approval_type,
    approved_amount: doc.approved_amount,
    approval_reason: doc.approval_reason,
    breakdown: doc.breakdown
      ? {
          collected_total: doc.breakdown.collected_total,
          venue_bill: doc.breakdown.venue_bill,
          gst_pct: doc.breakdown.gst_pct,
          gst_amount: doc.breakdown.gst_amount,
          duncit_pct: doc.breakdown.duncit_pct,
          duncit_amount: doc.breakdown.duncit_amount,
          payout_pct: doc.breakdown.payout_pct,
          payout_amount: doc.breakdown.payout_amount,
          version: doc.breakdown.version,
          net_amount: doc.breakdown.net_amount,
          platform_fee_pct: doc.breakdown.platform_fee_pct,
          platform_fee_amount: doc.breakdown.platform_fee_amount,
          pool_amount: doc.breakdown.pool_amount,
          club_admin_pct: doc.breakdown.club_admin_pct,
          club_admin_amount: doc.breakdown.club_admin_amount,
          share_pct: doc.breakdown.share_pct,
          share_amount: doc.breakdown.share_amount,
          commission_pct: doc.breakdown.commission_pct,
          commission_amount: doc.breakdown.commission_amount,
          duncit_revenue: doc.breakdown.duncit_revenue,
          attended_seats: doc.breakdown.attended_seats,
          booked_seats: doc.breakdown.booked_seats,
          attended_total: doc.breakdown.attended_total,
          venue_slot_price: doc.breakdown.venue_slot_price,
          include_slot_price: doc.breakdown.include_slot_price,
          venue_pricing_mode: doc.breakdown.venue_pricing_mode ?? 'FLAT',
          venue_pax: doc.breakdown.venue_pax ?? 0,
          venue_overtime_hours: doc.breakdown.venue_overtime_hours ?? 0,
          venue_overtime_amount: doc.breakdown.venue_overtime_amount ?? 0,
          venue_min_guests: doc.breakdown.venue_min_guests ?? 0,
          venue_people_counted: doc.breakdown.venue_people_counted ?? 0,
          venue_extra_amount: doc.breakdown.venue_extra_amount ?? 0,
          venue_agreed_model: doc.breakdown.venue_agreed_model ?? null,
          venue_agreed_rate: doc.breakdown.venue_agreed_rate ?? null,
          venue_gst_inclusive: doc.breakdown.venue_gst_inclusive === true,
          venue_commission_inclusive: doc.breakdown.venue_commission_inclusive === true,
          // Null on releases written before the bill could be evidence only.
          venue_bill_applied: doc.breakdown.venue_bill_applied ?? null,
          funding_shortfall: doc.breakdown.funding_shortfall ?? 0,
          coins_converted: doc.breakdown.coins_converted ?? 0,
          commission_offers: doc.breakdown.commission_offers ?? [],
          commission_waived: doc.breakdown.commission_waived ?? null,
        }
      : null,
    shortfall_funding_note: doc.shortfall_funding_note ?? '',
    tax: doc.tax
      ? { tds_amount: doc.tax.tds_amount, tcs_amount: doc.tax.tcs_amount, total_amount: doc.tax.total_amount }
      : null,
    commission_invoice_no: doc.commission_invoice?.invoice_no ?? null,
    commission_gst_deducted: doc.commission_invoice?.gst_on_top_amount ?? 0,
    created_at: doc.created_at.toISOString(),
    updated_at: doc.updated_at.toISOString(),
  };
}

/** Allowlists for the shared table engine (paymentReleaseRequestsTable — DUNCIT TABLE CONTRACT v1). */
const RELEASE_TABLE_CONFIG: TableEntityConfig = {
  searchFields: ['release_id', 'pod_title', 'beneficiary_name', 'beneficiary_email'],
  sortFields: {
    kind: 'kind',
    status: 'status',
    pod_title: 'pod_title',
    beneficiary_name: 'beneficiary_name',
    amount_requested: 'amount_requested',
    requested_at: 'requested_at',
    created_at: 'created_at',
  },
  filterFields: {
    status: { type: 'enum' },
    kind: { type: 'enum' },
    pod_id: { type: 'string' },
    pod_title: { type: 'string' },
    beneficiary_name: { type: 'string' },
    amount_requested: { type: 'number' },
    requested_at: { type: 'date' },
    created_at: { type: 'date' },
  },
  defaultSort: { created_at: -1 },
};

/**
 * The club-admin beneficiary for a pod: pod.club_id → the club's FIRST admin
 * user. Best-effort — a pod whose club has no admin simply has no club-admin
 * payout, it must never block completion.
 */
async function clubAdminBeneficiary(pod: any) {
  if (!pod.club_id) return null;
  const { ClubModel } = await import('@modules/clubs/club/club.model');
  const club = await ClubModel.findById(pod.club_id).select('admin_user_ids club_name');
  const adminId = club?.admin_user_ids?.[0];
  if (!adminId) return null;
  const admin = await UserModel.findById(adminId);
  if (!admin) return null;
  const email = admin.email ?? '';
  return {
    host_user_id: admin._id,
    name: [admin.first_name, admin.last_name].filter(Boolean).join(' ').trim() || email || 'Club Admin',
    email,
  };
}

/**
 * One ECOMM_PAYMENT release per seller who actually sold something on this pod.
 *
 * The amounts come from {@link computeSellerPayoutsForPod} — the SAME buckets
 * the product invoice bills — so the release can never credit a different
 * number from the one the seller was invoiced for. Sellers with nothing sold
 * (their reserved stock went back to them at completion) get no release at all
 * rather than a ₹0 one. Best-effort — a product hiccup must never fail a
 * completion.
 */
async function ecommReleaseRows(
  pod: any,
  actorId: string,
  notes: string,
  batch: string | null = null
): Promise<ReleaseRow[]> {
  // Idempotency guard, because there are two ways in: completePod creates
  // these up front (so they ride back to the caller and show in the completion
  // summary), and the legacy manual-release path creates them when the host
  // payment is approved. Whichever runs first wins; the other is a no-op.
  // Rejected ones do not count: a request Finance turned down in full can be
  // submitted again, and the sellers have to be on the new one too.
  const already = await PaymentReleaseModel.exists({
    pod_id: pod._id,
    kind: 'ECOMM_PAYMENT',
    status: { $in: ['PENDING', 'APPROVED'] },
  });
  if (already) return [];
  // Dynamic, like sendSellerProductInvoice below: productInvoice.service pulls in
  // the inventory + order models, which this module must not load eagerly.
  const { computeSellerPayoutsForPod, sellerTotals } = await import('./productInvoice.service');
  const bySeller = await computeSellerPayoutsForPod(pod, await getFinanceSettings());
  if (bySeller.size === 0) return [];
  const sellerIds = [...bySeller.keys()];
  const sellers = await UserModel.find({ _id: { $in: sellerIds } }).select('auth.email profile.first_name profile.last_name');
  const sellerById = new Map(sellers.map((s: any) => [String(s._id), s]));

  const rows: ReleaseRow[] = [];
  for (const [sellerId, bucket] of bySeller) {
    const { gross_total, commission_total, net_total } = sellerTotals(bucket);
    if (net_total <= 0) continue;
    const seller: any = sellerById.get(sellerId);
    if (!seller) {
      logs.server.warn('paymentRelease', 'ecommReleases', {
        pod_id: String(pod._id),
        sellerId,
        msg: 'product seller account not found — ECOMM payout skipped',
      });
      continue;
    }
    const email = seller.auth?.email ?? '';
    const name =
      [seller?.profile?.first_name, seller?.profile?.last_name].filter(Boolean).join(' ').trim() ||
      bucket.name;
    rows.push({
      release_id: releaseId(),
      batch_id: batch,
      kind: 'ECOMM_PAYMENT',
      pod_id: pod._id,
      pod_title: pod.pod_title,
      venue_id: null,
      host_user_id: seller._id,
      beneficiary_name: name,
      beneficiary_email: email,
      amount_requested: net_total,
      sale_gross_amount: gross_total,
      sale_commission_amount: commission_total,
      bill_url: '',
      evidence_media: [],
      notes,
      requested_by: new Types.ObjectId(actorId),
      requested_at: new Date(),
    });
  }
  return rows;
}

async function beneficiaryFor(kind: PaymentReleaseKind, pod: any, hostUserId?: string | null) {
  if (kind === 'VENUE_BILLING') {
    if (!pod.venue_id) throw new GraphQLError('This pod has no venue billing target', { extensions: { code: 'BAD_USER_INPUT' } });
    const venue = await VenueModel.findById(pod.venue_id);
    if (!venue) throw new GraphQLError('Venue not found', { extensions: { code: 'NOT_FOUND' } });
    if (!venue.owner_email) throw new GraphQLError('Venue owner email is missing', { extensions: { code: 'BAD_USER_INPUT' } });
    return {
      venue_id: venue._id,
      host_user_id: null,
      name: venue.venue_name || venue.owner_name || 'Venue',
      email: venue.owner_email,
    };
  }

  const hostId = hostUserId || String(pod.pod_hosts_id?.[0] ?? '');
  if (!hostId || !pod.pod_hosts_id?.some((id: any) => String(id) === hostId)) {
    throw new GraphQLError('Select a host assigned to this pod', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const host = await UserModel.findById(hostId);
  if (!host) throw new GraphQLError('Host user not found', { extensions: { code: 'NOT_FOUND' } });
  const email = host.email ?? '';
  return {
    venue_id: null,
    host_user_id: host._id,
    name: [host.first_name, host.last_name].filter(Boolean).join(' ').trim() || email || 'Host',
    email,
  };
}

// v2 snapshot: the party's legacy statement lines + the full waterfall, frozen
// at completion time so rate changes never rewrite history. `party` picks which
// side is "this beneficiary's": share_amount = the party's pool money (venue's
// booked slot price / host's remainder / the club-admin cut), share_pct = its %
// of the pool. The club-admin party has no commission of its own — its cut is
// paid out whole.
const settlementToBreakdown = (s: PodSettlement, party: 'HOST' | 'VENUE' | 'CLUB_ADMIN') => {
  const w = s.waterfall;
  if (party === 'CLUB_ADMIN') {
    return {
      collected_total: s.collected_total,
      venue_bill: s.venue_bill,
      gst_pct: 0,
      gst_amount: 0,
      duncit_pct: 0,
      duncit_amount: 0,
      payout_pct: w.club_admin_pct,
      payout_amount: w.club_admin_amount,
      version: SETTLEMENT_ENGINE_VERSION,
      net_amount: w.net_amount,
      platform_fee_pct: w.platform_fee_pct,
      platform_fee_amount: w.platform_fee_amount,
      pool_amount: w.pool_amount,
      club_admin_pct: w.club_admin_pct,
      club_admin_amount: w.club_admin_amount,
      share_pct: w.club_admin_pct,
      share_amount: w.club_admin_amount,
      commission_pct: 0,
      commission_amount: 0,
      duncit_revenue: w.duncit_revenue,
      ...frozenInputsOf(s),
    };
  }
  const isHost = party === 'HOST';
  const legacy = isHost ? s.host : s.venue!;
  const shareAmount = isHost ? w.host_amount : w.venue_amount;
  const sharePct = w.pool_amount > 0 ? Math.round((shareAmount / w.pool_amount) * 10000) / 100 : 0;
  return {
    collected_total: legacy.collected_total,
    venue_bill: legacy.venue_bill,
    gst_pct: legacy.gst_pct,
    gst_amount: legacy.gst_amount,
    duncit_pct: legacy.duncit_pct,
    duncit_amount: legacy.duncit_amount,
    payout_pct: legacy.payout_pct,
    payout_amount: legacy.payout_amount,
    version: SETTLEMENT_ENGINE_VERSION,
    net_amount: w.net_amount,
    platform_fee_pct: w.platform_fee_pct,
    platform_fee_amount: w.platform_fee_amount,
    pool_amount: w.pool_amount,
    club_admin_pct: w.club_admin_pct,
    club_admin_amount: w.club_admin_amount,
    share_pct: sharePct,
    share_amount: shareAmount,
    commission_pct: isHost ? w.host_commission_pct : w.venue_commission_pct,
    commission_amount: isHost ? w.host_commission_amount : w.venue_commission_amount,
    duncit_revenue: w.duncit_revenue,
    ...frozenInputsOf(s),
  };
};

/** What the payout was computed from, frozen onto the release: the attendance
 * (a later scan changes it) and the venue's slot price beside its final bill (a
 * slot can be re-priced). A reviewer could never re-derive either afterwards —
 * they have to be stamped. */
/** The shortest funding note an approval with a shortfall may carry. */
export const MIN_SHORTFALL_FUNDING_NOTE = 10;

/**
 * Who funds a request's shortfall, checked. A completion whose payouts exceed
 * what its pod took (the venue and club admin paid in full while the host side
 * went below zero) is money leaving from somewhere else, so it is approved only
 * once the reviewer says where from — and that is recorded on every release.
 * Returns '' when there is no shortfall; throws when there is one and no note.
 */
export function shortfallFundingNote(shortfall: number, note: unknown): string {
  if (!(shortfall > 0)) return '';
  const text = typeof note === 'string' ? note.trim() : '';
  if (text.length < MIN_SHORTFALL_FUNDING_NOTE) {
    throw new GraphQLError(
      `This request pays out ₹${shortfall.toFixed(2)} more than its pod's takings cover. ` +
        `Say who funds that amount (at least ${MIN_SHORTFALL_FUNDING_NOTE} characters) to approve it.`,
      { extensions: { code: 'BAD_USER_INPUT', funding_shortfall: shortfall } }
    );
  }
  return text;
}

const frozenInputsOf = (s: PodSettlement) => ({
  attended_seats: s.attended_seats,
  booked_seats: s.booked_seats,
  attended_total: s.attended_total,
  venue_slot_price: s.venue_slot_price,
  include_slot_price: s.include_slot_price,
  venue_pricing_mode: s.venue_pricing_mode,
  venue_pax: s.venue_pax,
  venue_overtime_hours: s.venue_overtime_hours,
  venue_overtime_amount: s.venue_overtime_amount,
  venue_min_guests: s.venue_min_guests,
  venue_people_counted: s.venue_people_counted,
  venue_extra_amount: s.venue_extra_amount,
  venue_agreed_model: s.venue_agreed_model,
  venue_agreed_rate: s.venue_agreed_rate,
  venue_gst_inclusive: s.venue_gst_inclusive,
  venue_commission_inclusive: s.venue_commission_inclusive,
  venue_bill_applied: s.venue_bill_applied,
  funding_shortfall: s.funding_shortfall,
  coins_converted: s.coins_converted,
  commission_offers: s.commission_offers,
  commission_waived: s.commission_offers.length > 0 ? s.commission_waived : null,
});

function statementTypeLabel(kind: PaymentReleaseKind): string {
  if (kind === 'HOST_PAYMENT') return 'host commission';
  if (kind === 'CLUB_ADMIN') return 'club admin payout';
  if (kind === 'ECOMM_PAYMENT') return 'product sales payout';
  if (kind === 'VENUE_RENTAL') return 'rented items payout';
  return 'venue payout';
}

// ECOMM_PAYMENT falls through to the default: a seller reads "Your Payout"
// exactly like a venue owner does.
function payoutLabel(kind: PaymentReleaseKind): string {
  if (kind === 'HOST_PAYMENT') return 'Your Commission';
  if (kind === 'CLUB_ADMIN') return 'Club Admin Payout';
  return 'Your Payout';
}

/** The WhatsApp scenario each kind of payout announces. */
const WA_PAYOUT_EVENT: Record<PaymentReleaseKind, string> = {
  HOST_PAYMENT: 'HOST_PAYMENT_SENT',
  VENUE_BILLING: 'VENUE_PAYMENT_SENT',
  CLUB_ADMIN: 'CLUB_ADMIN_PAYMENT_SENT',
  // Never actually sent from here — the seller's ECOMM_PAYMENT_SENT WhatsApp
  // rides their product invoice instead (see sendSellerProductInvoice). Mapped because
  // the Record is exhaustive over the kind union.
  ECOMM_PAYMENT: 'ECOMM_PAYMENT_SENT',
  // Venue money either way: the venue's own payout scenario announces it.
  VENUE_RENTAL: 'VENUE_PAYMENT_SENT',
};

/**
 * The beneficiary's account, loaded for the phone number the WhatsApp funnel
 * reads off it — the release itself carries only an email. Venue money is owed
 * to the venue's owner user; host and club-admin money to `host_user_id`.
 */
async function beneficiaryUser(doc: IPaymentRelease) {
  const fields = 'auth.phone communication.whatsapp';
  if (doc.kind === 'VENUE_BILLING' || doc.kind === 'VENUE_RENTAL') {
    const venue = doc.venue_id ? await VenueModel.findById(doc.venue_id).select('owner_user_id') : null;
    if (!venue?.owner_user_id) return null;
    return UserModel.findById(venue.owner_user_id).select(fields).lean<Record<string, any> | null>();
  }
  if (!doc.host_user_id) return null;
  return UserModel.findById(doc.host_user_id).select(fields).lean<Record<string, any> | null>();
}

/**
 * The template values, in the registry's order for this kind. The club-admin
 * template asks for the club and the payment id where the host and venue ones
 * ask for the pod's time, so the two shapes are built apart.
 */
async function payoutWaParams(doc: IPaymentRelease, payout: number, pod: any): Promise<string[]> {
  const date = appDate(pod?.pod_date_time);
  const time = appTime(pod?.pod_date_time);
  // No currency symbol: every payout template prints the rupee sign itself.
  const amount = payout.toFixed(2);
  if (doc.kind === 'CLUB_ADMIN') {
    const { ClubModel } = await import('@modules/clubs/club/club.model');
    const club = pod?.club_id ? await ClubModel.findById(pod.club_id).select('club_name') : null;
    return [
      doc.beneficiary_name,
      doc.pod_title,
      club?.club_name ?? '',
      doc.pod_title,
      doc.release_id,
      date,
      amount,
    ];
  }
  return [doc.beneficiary_name, doc.pod_title, doc.pod_title, date, time, amount];
}

/**
 * The same news as the statement email, on WhatsApp: the payout is out, for the
 * amount {@link releasePayout} says was moved.
 *
 * The pod is read here because the release stores the pod's title but not its
 * schedule, and the templates want the date and the time as separate values.
 */
async function notifyApprovalWhatsapp(doc: IPaymentRelease, payout: number) {
  const pod = await PodModel.findById(doc.pod_id).select('pod_date_time club_id');
  const user = await beneficiaryUser(doc);
  await whatsappService.send({
    event: WA_PAYOUT_EVENT[doc.kind],
    entityId: String(doc._id),
    user,
    name: doc.beneficiary_name,
    params: await payoutWaParams(doc, payout, pod),
  });
}

/** A payout notice by mail, for a payee who has an address. A blank one is
 * skipped, so it never stops the WhatsApp message that follows. */
const mailPayee = async (mail: Parameters<typeof sendEmail>[0]) => {
  if (mail.to) await sendEmail(mail);
};

// On approval, email the beneficiary their payout statement and tell them the
// same on WhatsApp. When the release carries a settlement breakdown (the
// host-completion flow), a payout PDF is generated and attached with the
// reconciled lines. Best-effort.
async function notifyApproval(doc: IPaymentRelease) {
  if (doc.status !== 'APPROVED') return;
  // A seller is told about this money ONCE, by their product invoice —
  // sendSellerProductInvoice already emails the PDF and fires
  // ECOMM_PAYMENT_SENT for what this release credits. Sending a payout
  // statement here too would bill one sale twice in the seller's inbox.
  if (doc.kind === 'ECOMM_PAYMENT') return;
  try {
    const fs = await getFinanceSettings();
    const cur = fs.currency_symbol;
    const money = (n: number) => `${cur}${(Number(n) || 0).toFixed(2)}`;
    const isHost = doc.kind === 'HOST_PAYMENT';
    const isClubAdmin = doc.kind === 'CLUB_ADMIN';
    const b = doc.breakdown;
    const payout = releasePayout(doc);
    const attachments = [];
    // The payout PDF renders HOST/VENUE statements; the club-admin cut ships as
    // a plain statement email (no PDF template for it).
    if (b && !isClubAdmin) attachments.push(await payoutStatementPdf(doc, b, fs));
    await mailPayee({
      to: doc.beneficiary_email,
      subject: `Payout approved · ${doc.pod_title}`,
      template: 'payout-statement',
      category: 'billing',
      vars: {
        name: doc.beneficiary_name,
        pod_title: doc.pod_title,
        statement_type: statementTypeLabel(doc.kind),
        venue_bill: money(b?.venue_bill ?? 0),
        gst_amount: money(b?.gst_amount ?? 0),
        duncit_label: isHost ? 'Duncit Taken' : 'Duncit Cut',
        duncit_amount: money(b?.duncit_amount ?? 0),
        payout_label: payoutLabel(doc.kind),
        payout_amount: money(payout),
        approval_type: doc.approval_type ?? 'FULL',
        reason: doc.approval_reason ?? '',
      },
      attachments,
    });
    await notifyApprovalWhatsapp(doc, payout);
  } catch (error) {
    logs.server.warn('paymentRelease', 'notifyApproval', { error, msg: 'approval email failed' });
  }
}

/**
 * Tell each beneficiary their payout is now with Finance.
 *
 * Completing a pod creates every release PENDING, and until Finance decides
 * nobody heard a thing — the host, the venue and the club admin each asked
 * support where their money was. One email per release, quoting what was
 * requested; the venue's names the bill it was filed against. Sellers are left
 * out: their product invoice is the one message about that money (see
 * notifyApproval). Email only — the decision itself goes out on both channels.
 * Best-effort: the releases are saved before anyone is told.
 */
async function notifySubmitted(releases: readonly IPaymentRelease[]) {
  // Finance hears about every release waiting for it, sellers' included.
  announcePaymentReleases(releases);
  const told = releases.filter((doc) => doc.kind !== 'ECOMM_PAYMENT' && doc.beneficiary_email);
  if (told.length === 0) return;
  try {
    const fs = await getFinanceSettings();
    for (const doc of told) {
      // eslint-disable-next-line no-await-in-loop -- a handful of releases per pod
      await sendEmail({
        to: doc.beneficiary_email,
        subject: `Payout submitted for review · ${doc.pod_title}`,
        template: 'payout-submitted',
        category: 'billing',
        vars: {
          name: doc.beneficiary_name,
          pod_title: doc.pod_title,
          amount: `${fs.currency_symbol}${(Number(doc.amount_requested) || 0).toFixed(2)}`,
          release_id: doc.release_id,
          bill_note: doc.bill_url ? 'Based on the venue bill uploaded at completion.' : '-',
        },
      });
    }
  } catch (error) {
    logs.server.warn('paymentRelease', 'notifySubmitted', { error });
  }
}

/** The WhatsApp scenario each kind of rejected payout announces — one shared
 * campaign, one key per audience so the Automation board groups them. */
const WA_PAYOUT_REJECTED_EVENT: Record<PaymentReleaseKind, string> = {
  HOST_PAYMENT: 'HOST_PAYMENT_REJECTED',
  VENUE_BILLING: 'VENUE_PAYMENT_REJECTED',
  CLUB_ADMIN: 'CLUB_ADMIN_PAYMENT_REJECTED',
  ECOMM_PAYMENT: 'ECOMM_PAYMENT_REJECTED',
  VENUE_RENTAL: 'VENUE_PAYMENT_REJECTED',
};

/**
 * Tell the beneficiary Finance turned their payout down, and why.
 *
 * An approval mailed a statement; a rejection said nothing at all, so a host
 * waited on money that was never coming and found out by asking support. The
 * reason Finance typed is the whole message — it is what they can act on.
 * A release is reviewed once (only PENDING can be), so it is keyed on itself.
 * Best-effort: the decision is saved before anybody is told.
 */
async function notifyRejection(doc: IPaymentRelease) {
  if (doc.status !== 'REJECTED') return;
  try {
    const fs = await getFinanceSettings();
    const amount = `${fs.currency_symbol}${(Number(doc.amount_requested) || 0).toFixed(2)}`;
    const reason = (doc.approval_reason ?? '').trim() || '-';
    await mailPayee({
      to: doc.beneficiary_email,
      subject: `Payout not approved · ${doc.pod_title}`,
      template: 'payout-rejected',
      category: 'billing',
      vars: {
        name: doc.beneficiary_name,
        pod_title: doc.pod_title,
        amount,
        reason,
        release_id: doc.release_id,
      },
    });
    await whatsappService.send({
      event: WA_PAYOUT_REJECTED_EVENT[doc.kind],
      entityId: `${String(doc._id)}:REJECTED`,
      user: await beneficiaryUser(doc),
      name: doc.beneficiary_name,
      params: [doc.beneficiary_name, doc.pod_title, amount, reason],
    });
  } catch (error) {
    logs.server.warn('paymentRelease', 'notifyRejection', { error, release_id: doc.release_id });
  }
}

// Validate a review payload against the pending request and return the decided
// fields. Throws the same BAD_USER_INPUT errors as before, in the same order.
function parseReviewInput(doc: IPaymentRelease, input: any) {
  const status = input.status;
  if (!['APPROVED', 'REJECTED'].includes(status)) {
    throw new GraphQLError('Select approval status', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const approvalType = input.approval_type || 'FULL';
  if (status === 'APPROVED' && !['FULL', 'PARTIAL'].includes(approvalType)) {
    throw new GraphQLError('Select full or partial release', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const amount = approvalType === 'FULL' ? doc.amount_requested : Number(input.approved_amount);
  if (status === 'APPROVED' && (!Number.isFinite(amount) || amount <= 0 || amount > doc.amount_requested)) {
    throw new GraphQLError('Approved amount must be between 1 and requested amount', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  const reason = clean(input.approval_reason);
  if ((status === 'REJECTED' || approvalType === 'PARTIAL') && !reason) {
    throw new GraphQLError('Reason is required for partial release or rejection', { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { status, approvalType, amount, reason };
}

/**
 * The seller's money on a pod settled by hand. completePod normally raises
 * these requests already (and the guard inside makes this a no-op), but a pod
 * settled through the legacy manual-release flow reaches an approved host
 * payment without ever passing through it — and used to leave every seller
 * unpaid. A held one stays PENDING, and its seller hears nothing until it is paid.
 */
async function paySellersWithHost(doc: IPaymentRelease) {
  try {
    const pod = await PodModel.findById(doc.pod_id).select('pod_title product_requests');
    const actorId = doc.reviewed_by ? String(doc.reviewed_by) : String(doc.requested_by ?? '');
    if (!pod || !(pod as any).product_requests?.length || !actorId) return;
    // Requests still waiting from before sellers were invoiced on their own approval.
    await PaymentReleaseModel.updateMany(
      { pod_id: doc.pod_id, kind: 'ECOMM_PAYMENT', status: 'PENDING', sale_gross_amount: null },
      { $set: { invoice_due: true } }
    );
    const rows = await ecommReleaseRows(pod, actorId, doc.notes);
    for (const release of (await PaymentReleaseModel.insertMany(rows)) as IPaymentRelease[]) {
      await autoApprove(release, actorId);
    }
  } catch (e) {
    logs.server.warn('paymentRelease', 'paySellersWithHost', { error: e, msg: 'seller payouts failed' });
  }
}

/**
 * A host's approval used to invoice every seller of the pod. A request raised
 * then (no sale recorded on it), on a pod whose host was paid then, has had its
 * invoice: approving it now must not send a second one.
 */
async function invoicedWithHost(doc: IPaymentRelease): Promise<boolean> {
  if (typeof doc.sale_gross_amount === 'number' || doc.invoice_due) return false;
  return !!(await PaymentReleaseModel.exists({ pod_id: doc.pod_id, kind: 'HOST_PAYMENT', status: 'APPROVED' }));
}

/**
 * A seller's product invoice and "payment sent" message, raised by their own
 * approved release — the moment their wallet is credited. A held payout
 * therefore says nothing until it is released, and a release is approved only
 * once. Best-effort: the money is saved before anybody is told.
 */
async function sendSellerProductInvoice(doc: IPaymentRelease) {
  try {
    if (await invoicedWithHost(doc)) return;
    const pod = await PodModel.findById(doc.pod_id)
      .select('pod_title product_requests')
      .setOptions({ includeDeleted: true })
      .orFail();
    const partial = doc.approval_type === 'PARTIAL';
    const { sendSellerPayoutInvoice } = await import('./productInvoice.service');
    await sendSellerPayoutInvoice(pod, await getFinanceSettings(), {
      sellerId: String(doc.host_user_id),
      paid: releasePayout(doc),
      approvalType: partial ? 'PARTIAL' : 'FULL',
      reason: partial ? String(doc.approval_reason) : '',
    });
  } catch (error) {
    logs.server.warn('paymentRelease', 'sendSellerProductInvoice', { error, release_id: doc.release_id });
  }
}

/**
 * Stamps the pod complete, once: true when this call is the one that did it.
 *
 * An atomic stamp, not pod.save(): a save re-validates the WHOLE document, so
 * one unrelated invalid field on an old pod would refuse the completion.
 */
async function stampCompleted(podId: unknown, session: ClientSession | undefined): Promise<boolean> {
  const stamped = await PodModel.updateOne(
    { _id: podId, completed_at: null },
    { $set: { completed_at: new Date() } },
    { session }
  );
  return stamped.modifiedCount > 0;
}

/** What a pod's completion sets off once its stamp is saved: the unsold reserved stock goes back to the
 * brand, and the monitored trail gets its COMPLETE entry. */
async function onPodCompleted(
  pod: any,
  entry: { source: 'HOST' | 'SYSTEM'; actorUserId: string | null; note: string }
) {
  const { podService } = await import('@modules/pods/pod/pod.service');
  await podService.releaseCompletedPodStock(pod._id).catch((e: Error) => {
    logs.server.warn('paymentRelease', 'onPodCompleted', { error: e, msg: 'stock release failed' });
  });
  const { podAuditService } = await import('@modules/pods/podAudit/podAudit.service');
  await podAuditService.record({ pod, action: 'COMPLETE', ...entry });
}

// A pod completed by a finance approval (rather than a host submission) must
// still leave a COMPLETE entry in the monitored trail. The payout is already
// saved here, so a failure is logged and never reported as an unpaid release.
async function onCompletedByApproval(doc: IPaymentRelease) {
  try {
    const pod = await PodModel.findById(doc.pod_id).setOptions({ includeDeleted: true }).orFail();
    await onPodCompleted(pod, {
      source: 'SYSTEM',
      actorUserId: doc.reviewed_by ? String(doc.reviewed_by) : null,
      note: `Pod completed by ${doc.kind} payout approval (${doc.release_id})`,
    });
  } catch (error) {
    logs.server.error('paymentRelease', 'onCompletedByApproval', { error, release_id: doc.release_id });
  }
}

/** What the wallet's ledger row says each kind of payout was for. */
const CREDIT_REASON: Record<PaymentReleaseKind, string> = {
  HOST_PAYMENT: 'Payout for',
  VENUE_BILLING: 'Venue payout for',
  VENUE_RENTAL: 'Venue payout for',
  CLUB_ADMIN: 'Club admin payout for',
  // Duncit collected this from the buyer; the seller who listed the stock is owed it.
  ECOMM_PAYMENT: 'Product sales payout for',
};

/** Whose wallet a release fills: the venue's owner for venue money (a bill or a rental), else the host,
 * the club's admin or the product seller named on it. */
async function walletOwnerOf(doc: IPaymentRelease): Promise<string | null> {
  if (doc.kind !== 'VENUE_BILLING' && doc.kind !== 'VENUE_RENTAL') {
    return doc.host_user_id ? String(doc.host_user_id) : null;
  }
  const venue = doc.venue_id
    ? await VenueModel.findById(doc.venue_id).select('owner_user_id')
    : null;
  if (venue?.owner_user_id) return String(venue.owner_user_id);
  // A venue without a linked owner user gets a statement but no wallet —
  // loud in the logs so Finance can fix the venue record, never silent.
  logs.server.warn('paymentRelease', 'applyApproval', {
    release_id: doc.release_id,
    msg: 'venue payout approved but the venue has no owner_user_id — wallet credit skipped',
  });
  return null;
}

/**
 * The wallet leg of an approved release: any TDS / TCS that is switched on is
 * recorded first, and the wallet gets what is left. Idempotent per release_id
 * in the wallet service. Answers the release as it now stands.
 */
async function creditBeneficiary(doc: IPaymentRelease, session: ClientSession | undefined): Promise<IPaymentRelease> {
  const userId = await walletOwnerOf(doc);
  if (!userId) return doc;
  const paid = await withholdTax(doc, userId, session);
  const { walletService } = await import('@modules/finance/wallet/wallet.service');
  await walletService.creditPodPayout(userId, releasePayout(paid), {
    pod_id: paid.pod_id,
    release_id: paid.release_id,
    reason: `${CREDIT_REASON[paid.kind]} ${paid.pod_title}`,
    session,
  });
  return paid;
}

/**
 * A product seller's money waits for the buyers' return windows (see
 * sellerPayoutHold). Checked before anything is written, so a held release stays
 * PENDING on a database with or without transactions.
 */
async function assertPayoutNotHeld(id: unknown, approvedAmount: number, session: ClientSession | undefined) {
  const pending = await PaymentReleaseModel.findOne({ _id: id, status: 'PENDING', kind: 'ECOMM_PAYMENT' }, null, {
    session,
  });
  if (!pending) return;
  // Dynamic for the same reason as the product invoices: it loads the order and inventory models.
  const { assertSellerPayoutDue } = await import('./sellerPayoutHold');
  const keptCommission = await assertSellerPayoutDue(pending, approvedAmount, session);
  // Goods went back after the request was raised: the commission invoice is for the sales that stayed.
  if (keptCommission !== undefined) {
    const recorded = { $set: { sale_commission_amount: keptCommission } };
    await PaymentReleaseModel.updateOne({ _id: id, status: 'PENDING' }, recorded, { session });
    pending.sale_commission_amount = keptCommission;
  }
  const { assertCommissionGstCovered } = await import('./commissionInvoice.service');
  await assertCommissionGstCovered(pending, approvedAmount);
}

/**
 * Records the decision on a waiting release and, when it approves, fills the
 * wallet and stamps the pod — in ONE transaction. A release can therefore never
 * read APPROVED without its money, and of two people deciding at once only one
 * counts: the other finds nothing PENDING and gets null.
 */
async function decideRelease(id: unknown, decision: AnyKeys<IPaymentRelease>): Promise<IPaymentRelease | null> {
  const { doc, completedPod } = await withTransaction(async (session) => {
    if (decision.status === 'APPROVED') await assertPayoutNotHeld(id, Number(decision.approved_amount), session);
    const decided = await PaymentReleaseModel.findOneAndUpdate(
      { _id: id, status: 'PENDING' },
      { $set: { ...decision, reviewed_at: new Date() } },
      { new: true, runValidators: true, session }
    );
    if (decided?.status !== 'APPROVED') return { doc: decided, completedPod: false };
    // A seller's commission invoice is numbered in the approval's own transaction, once, and
    // before the wallet: GST charged on top of the commission comes off the credit.
    // Dynamic like the hold above: it loads the order, inventory and brand models.
    const { issueCommissionInvoice } = await import('./commissionInvoice.service');
    const paid = await creditBeneficiary(await issueCommissionInvoice(decided, session), session);
    // Rental money is raised by the rentals sweep, not by a completion, so
    // approving it must never stamp the pod complete.
    const completes = decided.kind !== 'VENUE_RENTAL';
    return { doc: paid, completedPod: completes && (await stampCompleted(decided.pod_id, session)) };
  });
  if (!doc) return null;
  if (completedPod) await onCompletedByApproval(doc);
  if (doc.status === 'APPROVED' && doc.kind === 'HOST_PAYMENT') await paySellersWithHost(doc);
  if (doc.status === 'APPROVED' && doc.kind === 'ECOMM_PAYMENT') await sendSellerProductInvoice(doc);
  await notifyApproval(doc);
  await notifyRejection(doc);
  return doc;
}

/** The decision that pays a release everything it asked for. */
const fullApproval = (doc: IPaymentRelease, reviewerId: string) => ({
  status: 'APPROVED',
  approval_type: 'FULL',
  approved_amount: doc.amount_requested,
  reviewed_by: new Types.ObjectId(reviewerId),
});

/**
 * Approve a release without a manual Finance review — pod completion is the
 * trigger and the money moves automatically. The release keeps the full
 * approval trail (reviewer = the completing actor, reason recorded) so the
 * Finance portal history reads exactly like a manual approval.
 */
async function autoApprove(doc: IPaymentRelease, actorId: string) {
  try {
    await decideRelease(doc._id, {
      ...fullApproval(doc, actorId),
      approval_reason: 'Auto-approved on pod completion',
    });
  } catch (error) {
    // A held seller payout waits for Finance; the other sellers are still paid.
    if (!isSellerPayoutHeld(error)) throw error;
    logs.server.info('paymentRelease', 'autoApprove', { release_id: doc.release_id, msg: error.message });
  }
}

/**
 * Submitting a pod for settlement is what completes it — the payouts then wait
 * on Finance, the pod does not. Its requests and its `completed_at` are saved
 * together: a request Finance can pay never sits on a pod that did not complete,
 * and a failure half way leaves nothing behind.
 *
 * Every submission writes the pod first, so of two racing ones the second waits,
 * and `assertOpen` then sees what the first one saved.
 */
async function submitPod(
  pod: any,
  rows: ReleaseRow[],
  actorId: string | null,
  assertOpen: (session: ClientSession | undefined) => Promise<void>
): Promise<IPaymentRelease[]> {
  const { releases, completed } = await withTransaction(async (session) => {
    await PodModel.updateOne({ _id: pod._id }, { $set: { updated_at: new Date() } }, { session });
    await assertOpen(session);
    const saved = await PaymentReleaseModel.insertMany(rows, { session });
    return { releases: saved as IPaymentRelease[], completed: await stampCompleted(pod._id, session) };
  });
  if (completed) {
    await onPodCompleted(pod, {
      source: actorId ? 'HOST' : 'SYSTEM',
      actorUserId: actorId,
      note: 'Pod submitted for completion / settlement',
    });
  }
  return releases;
}

/** The releases one Finance row stands for: a completion's batch, or — for
 * rows written before batches — everything unbatched on the pod. */
export function releaseGroupFilter(groupId: string): Record<string, unknown> {
  return Types.ObjectId.isValid(groupId)
    ? { pod_id: new Types.ObjectId(groupId), batch_id: null }
    : { batch_id: groupId };
}

/** The slice of a pod and of the completion input the guards below read. */
interface CompletingPod {
  _id: unknown;
  pod_date_time?: Date | null;
  pod_end_date_time?: Date | null;
  venue_id?: unknown;
  venue_slot_id?: unknown;
  pod_hosts_id?: unknown[] | null;
  pod_party_media?: { url: string; type?: string | null }[] | null;
}
interface CompleteInput {
  evidence_media?: unknown[] | null;
  venue_bill_amount?: unknown;
  venue_bill_url?: string | null;
  include_slot_price?: boolean | null;
  venue_extra_amount?: number | null;
}

/** Only a host of the pod (or an admin) may complete it. */
function assertMayComplete(pod: CompletingPod, actor: { id: string; isAdmin: boolean }) {
  const isHost = (pod.pod_hosts_id ?? []).some((id) => String(id) === actor.id);
  if (!isHost && !actor.isAdmin) {
    throw new GraphQLError('Only a host of this pod can complete it', { extensions: { code: 'FORBIDDEN' } });
  }
  // The host's window opens shortly before the end — the same rule that greys
  // Complete in Host Studio, enforced here because a greyed row is not a gate.
  // An admin settling a pod by hand is not held to it.
  if (!actor.isAdmin && !podCompletionOpen(pod)) {
    throw new GraphQLError(
      `This pod can be completed from ${POD_COMPLETE_LEAD_MINUTES} minutes before it ends`,
      { extensions: { code: 'BAD_REQUEST' } }
    );
  }
}

/** ANY live release on the pod blocks completion — not just the host leg. A
 * manual VENUE_BILLING release (the legacy Finance flow) already paid the
 * venue once; completing on top of it would mint a fresh release_id and pay
 * the venue a second time, past the wallet's per-release idempotency. */
async function assertNotSubmitted(pod: CompletingPod, session?: ClientSession) {
  const already = await PaymentReleaseModel.findOne(
    {
      pod_id: pod._id,
      kind: { $in: ['HOST_PAYMENT', 'VENUE_BILLING', 'CLUB_ADMIN', 'ECOMM_PAYMENT'] },
      status: { $in: LIVE_STATUSES },
    },
    null,
    { session }
  );
  if (already) throw alreadySubmitted();
}

/** A pod owes each party one payout, so a hand-raised request is refused while one still stands. */
async function assertNotRequested(row: ReleaseRow, session: ClientSession | undefined) {
  const { pod_id, kind, venue_id, host_user_id } = row;
  const already = await PaymentReleaseModel.findOne(
    { pod_id, kind, venue_id, host_user_id, status: { $in: LIVE_STATUSES } },
    null,
    { session }
  );
  if (already) throw conflict('This payment has already been requested for this pod');
}

/** What a release carries as evidence is the pod's OWN media — what the host
 * uploaded on the Upload Pod Media page and what the guests sent in from the
 * link they were given. The Admin panel completes with a list of its own, and
 * that is what it means there: a reviewer attaching what they were sent out of
 * band. Neither is required — a pod with no photos still owes its host the
 * money it took. */
function podEvidence(input: CompleteInput, pod: CompletingPod) {
  const passed = (input.evidence_media ?? [])
    .map((media) => clean((media as { url?: string } | null)?.url || (media as string)))
    .filter(Boolean)
    .map((url) => ({ url, type: mediaType(url) }));
  if (passed.length > 0) return passed;
  return (pod.pod_party_media ?? []).map((media) => ({
    url: media.url,
    type: media.type ?? mediaType(media.url),
  }));
}

/** The venue's final bill is optional — without one the booked slot price
 * stands. With one, the bill itself has to come along: the amount changes what
 * the venue is paid, and Finance approves it against the document. A build from
 * before any of this sends an amount and no slot-price choice; its bill is
 * evidence only (see venueChargeForPod), so it is not asked for a document it
 * has no way to upload.
 *
 * A free venue (its offer was FREE) is owed nothing for the booking, so there is
 * no bill to prove; extras it charged still need one, like any bill entered. */
function venueBillFor(pod: CompletingPod, input: CompleteInput, freeVenue = false) {
  const billAmount = pod.venue_id ? Math.max(0, Number(input.venue_bill_amount) || 0) : 0;
  const billUrl = billAmount > 0 ? clean(input.venue_bill_url) : '';
  if ((input.include_slot_price != null || freeVenue) && billAmount > 0 && !billUrl) {
    throw new GraphQLError('Upload the venue bill for the amount you entered', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  // A client that sends the extra charges (0 included) completes against the
  // amount agreed with the venue, and the venue's final bill is its proof —
  // required for every paid pod at a venue. Builds from before this never send
  // the field, and complete exactly as they always have.
  const agreedAmountClient = input.venue_extra_amount !== undefined && input.venue_extra_amount !== null;
  const extras = Math.max(0, Number(input.venue_extra_amount) || 0);
  const billOwed = !freeVenue || extras > 0;
  if (agreedAmountClient && pod.venue_id && billOwed && (billAmount <= 0 || !billUrl)) {
    throw new GraphQLError("Upload the venue's final bill and enter its total", {
      extensions: { code: 'BAD_USER_INPUT', reason: 'VENUE_BILL_REQUIRED' },
    });
  }
  return { billAmount, billUrl };
}

/** Whether the pod's venue booking was offered FREE (a free venue takes no counters, so the host's terms are the agreed ones). */
async function isFreeVenueBooking(slotId: unknown): Promise<boolean> {
  if (!slotId) return false;
  const { VenueSlotModel } = await import('@modules/venues/venueSlot/venueSlot.model');
  const slot = await VenueSlotModel.findById(slotId).select('offer.model').lean<{ offer?: { model?: string } | null }>();
  return slot?.offer?.model === 'FREE';
}

/** Refuse a settlement that would freeze a wrong payout while it is still
 * fixable. A venue pod with no slot link has no booked price to fall back on,
 * so without a bill its venue would silently be paid nothing. A pod settles on
 * the seats a host scanned in, so completing with nothing scanned would pay
 * everyone zero and freeze that as the answer — a one-way mistake, since the
 * release is what Finance later reviews. Only pods that HAD bookings are gated:
 * a pod nobody booked has nothing to scan. An EXPIRED pod is exempt: its host
 * can no longer mark anybody, so demanding a scan they cannot perform would
 * strand the pod uncompleted and leave the venue, the club admin and the
 * product sellers unpaid for a deadline only the host missed. */
function assertSettlementCompletable(
  settlement: {
    has_venue: boolean;
    venue_slot_linked: boolean;
    complete_expired: boolean;
    booked_seats: number;
    attended_seats: number;
    is_free?: boolean;
  },
  billAmount: number,
) {
  // A free pod settles nothing (has_venue is false), so the bill rule never
  // reaches it. The attendance rule below DOES still apply to it, on purpose:
  // completing a pod locks its roster for everybody, so completing a free pod
  // with nobody scanned would permanently cost every guest their attendance —
  // the "Visited" status, the rating link, the feedback reward. That is not a
  // money rule, so it stays. It can never strand the pod: a pod nobody booked
  // has nothing to scan, and an EXPIRED pod is exempt, exactly as a paid one.
  if (settlement.is_free) {
    if (!settlement.complete_expired && settlement.booked_seats > 0 && settlement.attended_seats === 0) {
      throw new GraphQLError(
        'No attendance has been recorded for this pod. Scan each guest’s ticket before completing it.',
        { extensions: { code: 'ATTENDANCE_REQUIRED' } }
      );
    }
    return;
  }
  if (settlement.has_venue && !settlement.venue_slot_linked && billAmount <= 0) {
    throw new GraphQLError('Enter the venue bill amount — this pod has no booked slot price', {
      extensions: { code: 'BAD_USER_INPUT' },
    });
  }
  if (!settlement.complete_expired && settlement.booked_seats > 0 && settlement.attended_seats === 0) {
    throw new GraphQLError(
      'No attendance has been recorded for this pod. Scan each guest’s ticket before completing it — the payout is calculated from who attended.',
      { extensions: { code: 'ATTENDANCE_REQUIRED' } }
    );
  }
}

/** A free pod pays nobody through the platform: its host settles the venue
 * directly. Used by the manual-release path, the one way a request could still
 * be raised against one by hand. */
const freePodNoPayout = () =>
  new GraphQLError(
    'This is a free pod — the host settles the venue directly, so there is no platform payout to release.',
    { extensions: { code: 'FREE_POD_NO_PAYOUT' } }
  );

/**
 * Completing a FREE pod: the pod is completed — `completed_at`, the unsold
 * stock back to its brand, the COMPLETE audit entry, the leaderboard points —
 * and NOTHING is asked of Finance for it: no host, venue or club-admin release
 * (no ₹0 rows either), no venue bill, no wallet credit. Product sellers who
 * sold on the pod are still owed their own sales and get their ECOMM releases.
 *
 * Idempotent: a free pod already completed answers CONFLICT, the same as a
 * paid pod already submitted.
 */
async function completeFreePod(pod: any, input: any, actor: { id: string; isAdmin: boolean }) {
  if (pod.completed_at) throw alreadySubmitted();
  const settlement = await computePodSettlement(String(pod._id), 0, input.host_user_id ?? null, null);
  assertSettlementCompletable(settlement, 0);
  const rows = await ecommReleaseRows(pod, actor.id, clean(input.notes), batchId());
  const releases = await submitPod(pod, rows, actor.id, async (session) => {
    const completed = await PodModel.findOne({ _id: pod._id, completed_at: { $ne: null } }, null, { session });
    if (completed) throw alreadySubmitted();
  });
  await releaseOffersQuietly(pod._id, 'FREE_POD');
  const { leaderboardService } = await import('@modules/engagement/leaderboard/leaderboard.service');
  await leaderboardService.awardForCompletedPod(pod, input.host_user_id ?? null);
  logs.server.info('paymentRelease', 'completeFreePod', {
    pod_id: String(pod._id),
    seller_releases: releases.length,
    msg: 'free pod completed — no platform payout',
  });
  return { settlement, releases: releases.map(toPub) };
}

/**
 * What the pod's commission offers cost, on their usage records — the Loyalty
 * dashboard's figures. The releases above already carry the same numbers
 * frozen, so a failure here is logged and the offer scheduler repeats it.
 */
async function recordCommissionOffers(podId: unknown, settlement: PodSettlement): Promise<void> {
  try {
    await settleOffersOfPod(podId, {
      offers: settlement.commission_offers,
      waived: settlement.commission_waived,
      revenue: settlement.attended_total,
      host_receives: settlement.host_payout_amount,
      venue_receives: settlement.waterfall.venue_receives,
    });
  } catch (error) {
    logs.server.error('commissionOffer', 'settle', { error, pod_id: String(podId) });
  }
}

export const paymentReleaseService = {
  async list(filter?: { status?: string | null; kind?: PaymentReleaseKind | null }) {
    const query: any = {};
    if (filter?.status) query.status = filter.status;
    if (filter?.kind) query.kind = filter.kind;
    const docs = await PaymentReleaseModel.find(query).sort({ created_at: -1 }).limit(300);
    return docs.map(toPub);
  },

  /** Server-side table page (search/filter/sort/paginate) for the paymentReleaseRequestsTable query. */
  async table(input?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<IPaymentRelease>(
      PaymentReleaseModel,
      {},
      input,
      RELEASE_TABLE_CONFIG
    );
    return { rows: docs.map(toPub), total, page, page_size };
  },

  async create(input: any, actorId?: string | null) {
    const kind = input.kind as PaymentReleaseKind;
    if (!['VENUE_BILLING', 'HOST_PAYMENT'].includes(kind)) {
      throw new GraphQLError('Invalid payment release type', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const amount = Number(input.amount_requested);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new GraphQLError('Release amount must be greater than 0', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const pod = await PodModel.findById(input.pod_id);
    if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
    if (isFreePod(pod)) throw freePodNoPayout();
    const beneficiary = await beneficiaryFor(kind, pod, input.host_user_id);
    const evidence = (input.evidence_media ?? [])
      .map((media: any) => clean(media?.url || media))
      .filter(Boolean)
      .map((url: string) => ({ url, type: mediaType(url) }));
    const billUrl = clean(input.bill_url);
    if (kind === 'VENUE_BILLING' && !billUrl) {
      throw new GraphQLError('Upload a venue bill before requesting release', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    if (kind === 'HOST_PAYMENT' && evidence.length === 0) {
      throw new GraphQLError('Upload party photos or videos before requesting host payment', { extensions: { code: 'BAD_USER_INPUT' } });
    }
    const row: ReleaseRow = {
      release_id: releaseId(),
      kind,
      pod_id: pod._id,
      pod_title: pod.pod_title,
      venue_id: beneficiary.venue_id,
      host_user_id: beneficiary.host_user_id,
      beneficiary_name: beneficiary.name,
      beneficiary_email: beneficiary.email,
      amount_requested: amount,
      bill_url: billUrl,
      evidence_media: evidence,
      notes: clean(input.notes),
      requested_by: actorId ? new Types.ObjectId(actorId) : null,
      requested_at: new Date(),
    };
    const [doc] = await submitPod(pod, [row], actorId ?? null, (session) => assertNotRequested(row, session));
    return toPub(doc);
  },

  async review(id: string, input: any, reviewerId?: string | null) {
    const doc = await PaymentReleaseModel.findById(id);
    if (!doc) throw new GraphQLError('Payment release request not found', { extensions: { code: 'NOT_FOUND' } });
    const notPending = () =>
      new GraphQLError('Only pending requests can be reviewed', { extensions: { code: 'BAD_USER_INPUT' } });
    if (doc.status !== 'PENDING') throw notPending();
    const { status, approvalType, amount, reason } = parseReviewInput(doc, input);
    const outcome =
      status === 'APPROVED'
        ? {
            approval_type: approvalType,
            approved_amount: amount,
            shortfall_funding_note: shortfallFundingNote(
              Number(doc.breakdown?.funding_shortfall) || 0,
              input?.shortfall_funding_note
            ),
          }
        : { approval_type: null, approved_amount: 0 };
    const decided = await decideRelease(doc._id, {
      ...outcome,
      status,
      approval_reason: reason,
      reviewed_by: reviewerId ? new Types.ObjectId(reviewerId) : null,
    });
    // Somebody else decided it between the read and the write.
    if (!decided) throw notPending();
    return toPub(decided);
  },

  /** Host (or admin) completes a pod: optionally enter the venue's final bill
   * (amount + the bill itself), and the reconciled payout releases — host,
   * venue, club admin, product sellers — are created PENDING as ONE request for
   * Finance to approve. No wallet moves until then. Returns the computed
   * settlement + the created releases. */
  async completePod(input: any, actor: { id: string; isAdmin: boolean }) {
    const pod = await PodModel.findById(input.pod_id);
    if (!pod) throw new GraphQLError('Pod not found', { extensions: { code: 'NOT_FOUND' } });
    assertMayComplete(pod, actor);

    await assertNotSubmitted(pod);

    if (isFreePod(pod)) return completeFreePod(pod, input, actor);

    const evidence = podEvidence(input, pod);

    const { billAmount, billUrl } = venueBillFor(pod, input, await isFreeVenueBooking(pod.venue_slot_id));

    // The chosen beneficiary's commission override prices the settlement — a
    // co-host with a negotiated rate must not settle at the primary host's %.
    const settlement = await computePodSettlement(
      String(pod._id),
      billAmount,
      input.host_user_id ?? null,
      input.include_slot_price,
      venueUsageOf(input)
    );

    assertSettlementCompletable(settlement, billAmount);

    // Floored (the venue keeps its full booked price, so a thin pod leaves the
    // host side negative and a negative release would credit a wallet
    // backwards) and zeroed once the completion window has expired. Computed by
    // the settlement itself so the preview the host read and the release
    // Finance reviews can never quote different money.
    const hostPayout = settlement.host_payout_amount;
    // Why the release is nil, on the release — this is the row an operator
    // opens when the host asks where their money went.
    const forfeitNote = settlement.complete_expired
      ? `Host earnings forfeited: this pod was not completed before ${settlement.complete_deadline}, the deadline set by Admin > Pods > Pod Settings.`
      : '';
    const notes = [clean(input.notes), forfeitNote].filter(Boolean).join(' ');

    const rows: ReleaseRow[] = [];
    // Every release this submission creates carries the same batch id — that is
    // the one row Finance opens.
    const batch = batchId();
    const paysVenue =
      settlement.has_venue && !!settlement.venue && settlement.venue.payout_amount > 0;
    const hostBeneficiary = await beneficiaryFor('HOST_PAYMENT', pod, input.host_user_id);
    rows.push({
      release_id: releaseId(),
      batch_id: batch,
      kind: 'HOST_PAYMENT',
      pod_id: pod._id,
      pod_title: pod.pod_title,
      venue_id: null,
      host_user_id: hostBeneficiary.host_user_id,
      beneficiary_name: hostBeneficiary.name,
      beneficiary_email: hostBeneficiary.email,
      amount_requested: hostPayout,
      // The bill belongs on the venue's release; it rides here only when the
      // venue is owed nothing and so has no release of its own.
      bill_url: paysVenue ? '' : billUrl,
      evidence_media: evidence,
      notes,
      requested_by: new Types.ObjectId(actor.id),
      requested_at: new Date(),
      breakdown: settlementToBreakdown(settlement, 'HOST'),
    });

    if (paysVenue && settlement.venue) {
      const venueBeneficiary = await beneficiaryFor('VENUE_BILLING', pod);
      rows.push({
        release_id: releaseId(),
        batch_id: batch,
        kind: 'VENUE_BILLING',
        pod_id: pod._id,
        pod_title: pod.pod_title,
        venue_id: venueBeneficiary.venue_id,
        host_user_id: null,
        beneficiary_name: venueBeneficiary.name,
        beneficiary_email: venueBeneficiary.email,
        amount_requested: settlement.venue.payout_amount,
        bill_url: billUrl,
        evidence_media: [],
        notes: clean(input.notes),
        requested_by: new Types.ObjectId(actor.id),
        requested_at: new Date(),
        breakdown: settlementToBreakdown(settlement, 'VENUE'),
      });
    }

    // The club-admin cut is disbursed to the club's admin user — best-effort:
    // a club without an admin keeps the cut inside Duncit revenue as before.
    if (settlement.waterfall.club_admin_amount > 0) {
      const clubAdmin = await clubAdminBeneficiary(pod);
      if (clubAdmin) {
        rows.push({
          release_id: releaseId(),
          batch_id: batch,
          kind: 'CLUB_ADMIN',
          pod_id: pod._id,
          pod_title: pod.pod_title,
          venue_id: null,
          host_user_id: clubAdmin.host_user_id,
          beneficiary_name: clubAdmin.name,
          beneficiary_email: clubAdmin.email,
          amount_requested: settlement.waterfall.club_admin_amount,
          bill_url: '',
          evidence_media: [],
          notes: clean(input.notes),
          requested_by: new Types.ObjectId(actor.id),
          requested_at: new Date(),
          breakdown: settlementToBreakdown(settlement, 'CLUB_ADMIN'),
        });
      }
    }

    // Product sellers ride the same request, one release each for what they
    // actually sold on this pod.
    rows.push(...(await ecommReleaseRows(pod, actor.id, clean(input.notes), batch)));

    // The pod is complete from here; its money is not. Every release above is
    // PENDING and no wallet is credited until Finance approves the request —
    // the venue's amount can now come from a bill somebody typed in, and that
    // is checked against the uploaded document before it is paid.
    const releases = await submitPod(pod, rows, actor.id, (session) => assertNotSubmitted(pod, session));
    await recordCommissionOffers(pod._id, settlement);
    await notifySubmitted(releases);

    // Leaderboard points for host, venue owner and club admin ride the same
    // trigger. Best-effort and idempotent inside the service — a points hiccup
    // must never fail a completion whose wallets are already credited.
    const { leaderboardService } = await import(
      '@modules/engagement/leaderboard/leaderboard.service'
    );
    await leaderboardService.awardForCompletedPod(pod, String(hostBeneficiary.host_user_id));

    return { settlement, releases: releases.map(toPub) };
  },

  /**
   * Approve everything still pending on one pod's request, in full — the
   * Finance "Approve" on the request page. Each release is decided on its own
   * (see decideRelease), so two reviewers pressing the button together cannot
   * both pay it, and one whose wallet credit fails simply stays PENDING:
   * approving again is a safe retry. The others still go through.
   */
  async approveGroup(groupId: string, reviewerId: string, fundingNote?: string | null) {
    const pending = await PaymentReleaseModel.find({
      ...releaseGroupFilter(groupId),
      status: 'PENDING',
    }).sort({ created_at: 1 });
    if (pending.length === 0) {
      throw new GraphQLError('Nothing on this request is waiting for approval', {
        extensions: { code: 'BAD_USER_INPUT' },
      });
    }
    // Every release of one completion carries the same frozen shortfall.
    const shortfall = Math.max(0, ...pending.map((row) => Number(row.breakdown?.funding_shortfall) || 0));
    const note = shortfallFundingNote(shortfall, fundingNote);
    const failed: string[] = [];
    const held: string[] = [];
    for (const row of pending) {
      try {
        // Null when somebody else reviewed it meanwhile — then there is nothing to pay here.
        await decideRelease(row._id, {
          ...fullApproval(row, reviewerId),
          approval_reason: '',
          shortfall_funding_note: note,
        });
      } catch (error) {
        if (isSellerPayoutHeld(error)) {
          held.push(`${row.release_id}: ${error.message}`);
          continue;
        }
        logs.server.error('paymentRelease', 'approveGroup', {
          error,
          release_id: row.release_id,
          msg: 'payout credit failed — the release is still PENDING',
        });
        failed.push(row.release_id);
      }
    }
    if (failed.length > 0) {
      throw new GraphQLError(
        `Could not pay ${failed.join(', ')}. Nothing was lost — those are still pending, approve again to retry.`,
        { extensions: { code: 'INTERNAL_SERVER_ERROR' } }
      );
    }
    if (held.length > 0) throw conflict(held.join(' '));
  },

  /** A host's own completion payouts (their "Host Share" history). */
  async listMine(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return [];
    const docs = await PaymentReleaseModel.find({
      kind: 'HOST_PAYMENT',
      host_user_id: new Types.ObjectId(userId),
    })
      .sort({ created_at: -1 })
      .limit(200);
    return docs.map(toPub);
  },

  /** A venue owner's payouts across every venue they own (Venue Earnings). */
  async listMineVenue(userId: string) {
    if (!Types.ObjectId.isValid(userId)) return [];
    const venues = await VenueModel.find({ owner_user_id: new Types.ObjectId(userId) }).select('_id');
    if (venues.length === 0) return [];
    const docs = await PaymentReleaseModel.find({
      kind: 'VENUE_BILLING',
      venue_id: { $in: venues.map((v) => v._id) },
    })
      .sort({ created_at: -1 })
      .limit(200);
    return docs.map(toPub);
  },
};