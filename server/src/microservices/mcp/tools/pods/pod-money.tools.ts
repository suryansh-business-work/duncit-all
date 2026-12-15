import { parse } from 'graphql';
import { z } from 'zod';
import { GATEWAY_ENDPOINT } from '../../mcp.constants';
import { defined, runCrm as runAsPerson } from '../crm/lead-tools.shared';
import { defineTool } from '../define';
import type { ToolContext } from '../tool.types';
import { hasWaterfall, podMoneySplit, WATERFALL_FIELDS, type MoneyViewer, type PodMoneySplit, type PodWaterfall } from './pod-money.split';

/**
 * Where a pod's money goes, in the five rows its screens show: one tool per
 * screen. Each runs that screen's own query as the signed-in person, so the
 * permission check, the rates and the figures are the console's; none writes.
 */

const WATERFALL = `waterfall { ${WATERFALL_FIELDS.join(' ')} }`;
const OFFERS = 'commission_offers { name discount_pct components }';
const WAIVED = 'commission_waived { platform_fee host_commission venue_commission club_admin duncit_total }';

/** How the rows are to be read; told to the client with every answer that has them. */
export const HOW_TO_READ =
  'The five rows are what every Duncit screen shows and add back to the collection. Govt Charges (GST) is tax inside the ticket price: it goes to the government, so never count it as Duncit’s. Duncit Coins a buyer spent count at ₹1 inside the collection (coins_converted_total / coins_converted): Duncit funds them, never the host or the venue. Duncit Commission & Fees is the platform fee plus the host and venue commissions. Show the amounts as given; do not recalculate them.';

const ID = z.string().min(1).max(64);
const rupees = z.number().min(0).max(100_000_000);

/** The rows, or null with the reason when the API ran no calculation. */
function splitOf(waterfall: PodWaterfall, symbol: string, viewer: MoneyViewer, noneReason: string) {
  if (!hasWaterfall(waterfall)) return { money_split: null, no_split_reason: noneReason };
  return { money_split: podMoneySplit(waterfall, symbol, viewer), how_to_read: HOW_TO_READ };
}

interface PodFinanceBreakdown {
  waterfall: PodWaterfall;
  currency_symbol: string;
  is_free: boolean;
  [fact: string]: unknown;
}

const BREAKDOWN_QUERY = parse(`
  query McpPodMoneySplit($pod_id: ID!) {
    podFinanceBreakdown(pod_id: $pod_id) {
      pod_id pod_title settlement_status frozen is_free bookings_count collected_total coins_redeemed_total coins_converted_total
      smart_incentive_total refunded_total refunded_count currency_symbol has_venue completed_at
      ${OFFERS}
      ${WAIVED}
      ${WATERFALL}
    }
  }
`);

export const podMoneySplitTool = defineTool({
  name: 'pods_money_split',
  title: 'Pod money split',
  description:
    '[Pods · Read-only] Where one pod’s money goes, in the five rows its Finance page shows: host, venue, club admin, Duncit Commission & Fees, and Govt Charges (GST), each with its share, its lines and the formula behind every figure. Live rates until the pod settles, the frozen figures after. Runs podFinanceBreakdown with your own permissions (the pod’s host, its venue owner, or pod and finance staff). Never changes anything.',
  category: 'pods',
  listedOn: [GATEWAY_ENDPOINT, 'finance', 'pods', 'admin', 'regional-club-admin', 'app', 'partners'],
  schema: z.object({ pod_id: ID.describe('The pod’s id.') }).strict(),
  async run(context, args) {
    const { waterfall, ...facts } = await runAsPerson<PodFinanceBreakdown>(context, BREAKDOWN_QUERY, args, 'podFinanceBreakdown');
    const reason = facts.is_free ? 'A free pod collects nothing, so there is no split.' : 'Nothing has been collected on this pod, so there is no split.';
    return { pod: facts, ...splitOf(waterfall, facts.currency_symbol, 'staff', reason) };
  },
});

interface Projection {
  waterfall: PodWaterfall;
  minimum: { total_spots: number; payable_spots: number; waterfall: PodWaterfall } | null;
  [fact: string]: unknown;
}

const POTENTIAL_QUERY = parse(`
  query McpPotentialPodMoneySplit(
    $pod_amount: Float!, $no_of_spots: Int!, $venue_id: ID, $venue_amount: Float, $pod_type: PodType,
    $venue_commission_on_top: Float, $min_spots: Int, $venue_amount_at_min: Float,
    $venue_commission_on_top_at_min: Float, $venue_offer_model: VenueOfferModel, $venue_hours: Float
  ) {
    potentialPodEarnings(
      pod_amount: $pod_amount, no_of_spots: $no_of_spots, venue_id: $venue_id, venue_amount: $venue_amount,
      pod_type: $pod_type, venue_commission_on_top: $venue_commission_on_top, min_spots: $min_spots,
      venue_amount_at_min: $venue_amount_at_min, venue_commission_on_top_at_min: $venue_commission_on_top_at_min,
      venue_offer_model: $venue_offer_model, venue_hours: $venue_hours
    ) {
      total_spots payable_spots venue_budget is_free viable viability_reason minimum_viable_ticket_price
      venue_min_business commission_saving
      ${OFFERS}
      ${WATERFALL}
      minimum { total_spots payable_spots ${WATERFALL} }
    }
  }
`);

const SYMBOL_QUERY = parse('query McpMoneySymbol { publicFinanceSettings { currency_symbol } }');

const currencySymbol = async (context: ToolContext): Promise<string> =>
  (await runAsPerson<{ currency_symbol: string }>(context, SYMBOL_QUERY, {}, 'publicFinanceSettings')).currency_symbol;

const potentialSchema = z
  .object({
    pod_amount: rupees.describe('The ticket price per spot, GST included, in rupees.'),
    no_of_spots: z.number().int().min(1).max(100_000).describe('Every spot, the host’s own included (the host’s spot is free, so one less is sold).'),
    venue_id: ID.optional().describe('The picked venue, for its own commission.'),
    venue_amount: rupees.optional().describe('What the venue is paid for the booking (a quote’s venue_payout, or the slot’s price).'),
    pod_type: z.enum(['FREE', 'PAID']).optional(),
    venue_commission_on_top: rupees.optional().describe('A venue quote’s platform_fee, carried apart from venue_amount.'),
    min_spots: z.number().int().min(1).max(100_000).optional().describe('The fewest guests the venue booking allows, the host’s spot included.'),
    venue_amount_at_min: rupees.optional().describe('The venue’s amount at min_spots.'),
    venue_commission_on_top_at_min: rupees.optional().describe('The commission on top at min_spots.'),
    venue_offer_model: z.enum(['PER_GUEST', 'PER_HOUR', 'FLAT', 'FREE']).optional().describe('How the booking pays the venue.'),
    venue_hours: z.number().min(0).max(720).optional().describe('Hours the venue is booked for.'),
  })
  .strict();

export const potentialMoneySplitTool = defineTool({
  name: 'pods_potential_money_split',
  title: 'Create a Pod money split',
  description:
    '[Pods · Read-only] The last step of Create a Pod: what the signed-in host would earn at a ticket price and how the rest is shared, in the same five rows (host, venue, club admin, Duncit Commission & Fees, Govt Charges (GST)), with every spot sold and, with min_spots, at the fewest guests too. Says whether the pod is viable and why not. Ask the user for the price and the spots; never assume them. Runs potentialPodEarnings at your own rates. Never creates a pod.',
  category: 'pods',
  listedOn: [GATEWAY_ENDPOINT, 'app', 'partners'],
  schema: potentialSchema,
  async run(context, args) {
    const { waterfall, minimum, ...facts } = await runAsPerson<Projection>(context, POTENTIAL_QUERY, defined(args), 'potentialPodEarnings');
    const symbol = await currencySymbol(context);
    const reason = facts.is_free ? 'A free pod collects nothing, so there is no split.' : 'These inputs collect nothing, so there is no split.';
    const atMinimum: { money_split: PodMoneySplit | null } | null = minimum && {
      ...splitOf(minimum.waterfall, symbol, 'host', reason),
    };
    return {
      projection: { ...facts, currency_symbol: symbol },
      ...splitOf(waterfall, symbol, 'host', reason),
      at_fewest_guests: minimum && {
        total_spots: minimum.total_spots,
        payable_spots: minimum.payable_spots,
        money_split: atMinimum?.money_split ?? null,
      },
    };
  },
});

interface Settlement {
  waterfall: PodWaterfall;
  currency_symbol: string;
  [fact: string]: unknown;
}

// The roster is left out on purpose: the split needs no guest's name.
const SETTLEMENT_QUERY = parse(`
  query McpSettlementMoneySplit(
    $pod_id: ID!, $venue_bill_amount: Float!, $host_user_id: ID, $include_slot_price: Boolean,
    $venue_pax: Int, $overtime_hours: Float, $venue_extra_amount: Float
  ) {
    podSettlementPreview(
      pod_id: $pod_id, venue_bill_amount: $venue_bill_amount, host_user_id: $host_user_id,
      include_slot_price: $include_slot_price, venue_pax: $venue_pax, overtime_hours: $overtime_hours,
      venue_extra_amount: $venue_extra_amount
    ) {
      pod_id pod_title currency_symbol collected_total attended_total attended_seats booked_seats venue_bill
      venue_slot_price include_slot_price venue_overtime_amount venue_extra_amount has_venue
      complete_deadline complete_expired host_payout_amount funding_shortfall coins_converted is_free
      ${WATERFALL}
    }
  }
`);

const settlementSchema = z
  .object({
    pod_id: ID.describe('The pod’s id.'),
    venue_bill_amount: rupees.describe('The total on the venue’s bill, in rupees; 0 when there is none.'),
    host_user_id: ID.optional().describe('The host paid; the primary host when left out.'),
    include_slot_price: z.boolean().optional().describe('true: the bill on top of the slot price; false: instead of it; left out: the bill is evidence only.'),
    venue_pax: z.number().int().min(0).max(100_000).optional().describe('People a per-person booking is charged for.'),
    overtime_hours: z.number().min(0).max(100).optional().describe('Hours the pod ran past its slot.'),
    venue_extra_amount: rupees.optional().describe('Extra charges on the venue’s bill.'),
  })
  .strict();

export const settlementMoneySplitTool = defineTool({
  name: 'pods_settlement_money_split',
  title: 'Complete Pod money split',
  description:
    '[Pods · Read-only] What completing a pod would pay, in the five rows the Complete Pod dialog shows (host, venue, club admin, Duncit Commission & Fees, Govt Charges (GST)), from the seats scanned in at the door and the venue bill you pass. Ask the user for the bill; never assume it. Runs podSettlementPreview with your own permissions (the pod’s host, or pod staff). It previews: it does not complete the pod or pay anybody.',
  category: 'pods',
  listedOn: [GATEWAY_ENDPOINT, 'pods', 'admin', 'regional-club-admin', 'app', 'partners'],
  schema: settlementSchema,
  async run(context, args) {
    const { waterfall, ...facts } = await runAsPerson<Settlement>(context, SETTLEMENT_QUERY, defined(args), 'podSettlementPreview');
    return {
      settlement: facts,
      ...splitOf(waterfall, facts.currency_symbol, 'staff', 'No attended booking has paid anything, so there is no split.'),
    };
  },
});

interface CancellationRisk {
  waterfall: PodWaterfall;
  currency_symbol: string;
  [fact: string]: unknown;
}

const RISK_QUERY = parse(`
  query McpRiskMoneySplit($pod_id: ID!) {
    podCancellationRisk(pod_doc_id: $pod_id) {
      pod_id state at_risk hours_until_start cancel_at currency_symbol collected_total venue_amount shortfall
      venue_min_business below_min_business
      ${WATERFALL}
    }
  }
`);

export const riskMoneySplitTool = defineTool({
  name: 'pods_risk_money_split',
  title: 'Cancellation risk money split',
  description:
    '[Pods · Read-only] The money behind a pod’s cancellation risk: today’s collections in the five rows the risk panel shows (host, venue, club admin, Duncit Commission & Fees, Govt Charges (GST)), how far short the pod is and when it would be cancelled. A host row below zero is the loss that cancels it. Runs podCancellationRisk with your own permissions (admins). Never changes anything.',
  category: 'pods',
  listedOn: [GATEWAY_ENDPOINT, 'pods', 'admin', 'regional-club-admin'],
  schema: z.object({ pod_id: ID.describe('The pod’s id.') }).strict(),
  async run(context, args) {
    const { waterfall, ...facts } = await runAsPerson<CancellationRisk>(context, RISK_QUERY, args, 'podCancellationRisk');
    return {
      risk: facts,
      ...splitOf(waterfall, facts.currency_symbol, 'staff', 'This pod is in no state that runs the calculation, so there is no split.'),
    };
  },
});

/** The four screens that show a pod's money, each as one tool. */
export const POD_MONEY_TOOLS = [podMoneySplitTool, potentialMoneySplitTool, settlementMoneySplitTool, riskMoneySplitTool] as const;

/** Given where `pods_money_split` is listed: how an agent explains a pod's money. */
export const POD_MONEY_RULE =
  'Pod money: to explain where a pod’s money goes use pods_money_split, which answers in the five rows every Duncit screen shows: host, venue, club admin, Duncit Commission & Fees, Govt Charges (GST). GST is tax inside the ticket price and goes to the government: never call it Duncit’s or add it to Duncit’s commission. In a raw waterfall, duncit_revenue also holds the club admin cut, so it is not the Duncit row. Show the amounts as given and say so when reconciled is false.';
