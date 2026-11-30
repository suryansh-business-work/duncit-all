/**
 * Loyalty > Commission Offers > Dashboard: who was given an offer, who used it,
 * and what it cost Duncit. Money is counted only once a pod settles — a pod
 * that still carries its offer is "in progress" and has no figure yet. Nothing
 * here writes.
 */
import { Types } from 'mongoose';
import { loadUserMap, monthKeys, userNameOrDeleted } from '@utils/admin-ledger';
import { getFinanceSettings } from '@modules/finance/finance/finance.model';
import { VenueModel } from '@modules/venues/venue/venue.model';
import {
  CommissionOfferMemberModel,
  CommissionOfferModel,
  CommissionOfferUsageModel,
  type ICommissionOffer,
  type ICommissionOfferMember,
  type ICommissionOfferUsage,
} from './commissionOffer.model';
import { FREE_DISCOUNT_PCT, offerState, type BeneficiaryKind } from './commissionOffer.rules';
import { badOffer } from './commissionOffer.validator';

/** How many campaigns and how many members the dashboard ranks. */
const TOP = 10;

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);
const sumOf = <T>(rows: readonly T[], pick: (row: T) => number) => round2(rows.reduce((total, row) => total + (Number(pick(row)) || 0), 0));

type Usage = Pick<
  ICommissionOfferUsage,
  | 'offer_id'
  | 'member_id'
  | 'kind'
  | 'user_id'
  | 'venue_id'
  | 'pod_id'
  | 'discount_pct'
  | 'status'
  | 'reserved_at'
  | 'settled_at'
  | 'pod_revenue'
  | 'host_receives'
  | 'venue_receives'
  | 'waived_platform_fee'
  | 'waived_host_commission'
  | 'waived_venue_commission'
  | 'waived_club_admin'
  | 'waived_duncit'
>;

type Member = Pick<
  ICommissionOfferMember,
  'offer_id' | 'kind' | 'user_id' | 'venue_id' | 'pods_used' | 'email_state' | 'whatsapp_state'
>;

/** A host, or a venue: two venues of one owner are two beneficiaries. */
const beneficiaryOf = (row: { kind: BeneficiaryKind; user_id: unknown; venue_id?: unknown }) =>
  row.kind === 'HOST' ? `HOST:${String(row.user_id)}` : `VENUE:${String(row.venue_id)}`;

const distinct = (values: readonly string[]) => new Set(values).size;

/** Each pod once: two offers on one pod must not count its revenue twice. */
function podsOf(rows: readonly Usage[]): Usage[] {
  const byPod = new Map<string, Usage>();
  for (const row of rows) if (!byPod.has(String(row.pod_id))) byPod.set(String(row.pod_id), row);
  return [...byPod.values()];
}

function moneyTotals(settled: readonly Usage[]) {
  const pods = podsOf(settled);
  return {
    pod_revenue: sumOf(pods, (row) => row.pod_revenue),
    host_earned: sumOf(pods, (row) => row.host_receives),
    venue_earned: sumOf(pods, (row) => row.venue_receives),
    waived_duncit: sumOf(settled, (row) => row.waived_duncit),
    waived_platform_fee: sumOf(settled, (row) => row.waived_platform_fee),
    waived_host_commission: sumOf(settled, (row) => row.waived_host_commission),
    waived_venue_commission: sumOf(settled, (row) => row.waived_venue_commission),
    waived_club_admin: sumOf(settled, (row) => row.waived_club_admin),
  };
}

const monthOf = (date: Date | null | undefined) => (date ? date.toISOString().slice(0, 7) : '');

/** Every month of the window: the pods that took an offer, and the money given up on the ones that settled. */
function monthlySeries(keys: readonly string[], live: readonly Usage[], settled: readonly Usage[]) {
  const pods = new Map<string, Set<string>>();
  for (const row of live) {
    const month = monthOf(row.reserved_at);
    pods.set(month, (pods.get(month) ?? new Set()).add(String(row.pod_id)));
  }
  return keys.map((month) => ({
    month,
    pods: pods.get(month)?.size ?? 0,
    waived: sumOf(
      settled.filter((row) => monthOf(row.settled_at) === month),
      (row) => row.waived_duncit
    ),
  }));
}

function campaignRows(offers: readonly ICommissionOffer[], members: readonly Member[], live: readonly Usage[]) {
  return offers
    .map((offer) => {
      const id = String(offer._id);
      const its = members.filter((row) => String(row.offer_id) === id);
      const uses = live.filter((row) => String(row.offer_id) === id);
      const used = distinct(uses.map(beneficiaryOf));
      return {
        offer_id: id,
        name: offer.name,
        state: offerState(offer),
        discount_pct: offer.discount_pct,
        members: its.length,
        members_used: used,
        adoption_pct: percent(used, its.length),
        pods: distinct(uses.map((row) => String(row.pod_id))),
        waived: sumOf(uses, (row) => row.waived_duncit),
      };
    })
    .sort((a, b) => b.waived - a.waived || b.pods - a.pods)
    .slice(0, TOP);
}

async function topMembers(live: readonly Usage[]) {
  const groups = new Map<string, Usage[]>();
  for (const row of live) {
    const key = beneficiaryOf(row);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  const ranked = [...groups.values()]
    .map((rows) => ({ first: rows[0], pods: distinct(rows.map((row) => String(row.pod_id))), waived: sumOf(rows, (row) => row.waived_duncit) }))
    .sort((a, b) => b.waived - a.waived || b.pods - a.pods)
    .slice(0, TOP);
  const [users, venues] = await Promise.all([
    loadUserMap(ranked.map((row) => String(row.first.user_id))),
    VenueModel.find({ _id: { $in: ranked.map((row) => row.first.venue_id).filter(Boolean) } })
      .select('venue_name')
      .lean(),
  ]);
  const venueName = new Map(venues.map((venue) => [String(venue._id), venue.venue_name ?? '']));
  return ranked.map(({ first, pods, waived }) => ({
    kind: first.kind,
    user_id: String(first.user_id),
    name: userNameOrDeleted(users.get(String(first.user_id)), first.user_id),
    venue_name: first.venue_id ? (venueName.get(String(first.venue_id)) ?? '') : '',
    pods,
    waived,
  }));
}

function messageTotals(members: readonly Member[]) {
  const count = (pick: (row: Member) => string, state: string) => members.filter((row) => pick(row) === state).length;
  return {
    email_sent: count((row) => row.email_state, 'SENT'),
    email_failed: count((row) => row.email_state, 'FAILED'),
    whatsapp_sent: count((row) => row.whatsapp_state, 'SENT'),
    whatsapp_failed: count((row) => row.whatsapp_state, 'FAILED'),
  };
}

/** How many beneficiaries and pods had Duncit's charges waived whole, and how many only lowered. */
function freeAndReduced(live: readonly Usage[]) {
  const free = live.filter((row) => row.discount_pct >= FREE_DISCOUNT_PCT);
  const reduced = live.filter((row) => row.discount_pct < FREE_DISCOUNT_PCT);
  const freePods = new Set(free.map((row) => String(row.pod_id)));
  return {
    free_pods: freePods.size,
    free_members: distinct(free.map(beneficiaryOf)),
    // A pod with one offer of each is a free pod, counted once.
    reduced_pods: distinct(reduced.map((row) => String(row.pod_id)).filter((id) => !freePods.has(id))),
    reduced_members: distinct(reduced.map(beneficiaryOf)),
  };
}

export const commissionOfferStats = {
  /** Every campaign, or one. Totals are all-time; `months` bounds only the month-by-month series. */
  async stats(offerId?: string | null, months?: number | null) {
    if (offerId && !Types.ObjectId.isValid(offerId)) badOffer('Choose a commission offer');
    const span = Math.min(36, Math.max(1, Math.trunc(months ?? 12)));
    const scope = offerId ? { offer_id: new Types.ObjectId(offerId) } : {};
    const [fs, offers, members, usages] = await Promise.all([
      getFinanceSettings(),
      CommissionOfferModel.find(offerId ? { _id: scope.offer_id } : {}).lean<ICommissionOffer[]>(),
      CommissionOfferMemberModel.find({ ...scope, status: 'ACTIVE' })
        .select('offer_id kind user_id venue_id pods_used email_state whatsapp_state')
        .lean<Member[]>(),
      CommissionOfferUsageModel.find(scope)
        .select(
          'offer_id member_id kind user_id venue_id pod_id discount_pct status reserved_at settled_at pod_revenue host_receives ' +
            'venue_receives waived_platform_fee waived_host_commission waived_venue_commission waived_club_admin waived_duncit'
        )
        .lean<Usage[]>(),
    ]);
    const live = usages.filter((row) => row.status !== 'RELEASED');
    const settled = usages.filter((row) => row.status === 'REDEEMED');
    const invited = distinct(members.map(beneficiaryOf));
    const used = distinct(live.map(beneficiaryOf));
    const states = offers.map((offer) => offerState(offer));
    return {
      currency_symbol: fs.currency_symbol,
      offers_total: offers.length,
      offers_running: states.filter((state) => state === 'RUNNING').length,
      hosts_invited: distinct(members.filter((row) => row.kind === 'HOST').map(beneficiaryOf)),
      venues_invited: distinct(members.filter((row) => row.kind === 'VENUE').map(beneficiaryOf)),
      members_invited: invited,
      members_used: used,
      adoption_pct: percent(used, invited),
      pods_total: distinct(live.map((row) => String(row.pod_id))),
      pods_in_progress: distinct(live.filter((row) => row.status === 'RESERVED').map((row) => String(row.pod_id))),
      pods_settled: distinct(settled.map((row) => String(row.pod_id))),
      pods_released: distinct(usages.filter((row) => row.status === 'RELEASED').map((row) => String(row.pod_id))),
      ...freeAndReduced(live),
      ...moneyTotals(settled),
      messages: messageTotals(members),
      monthly: monthlySeries(monthKeys(span), live, settled),
      campaigns: campaignRows(offers, members, live),
      top_members: await topMembers(live),
    };
  },
};
