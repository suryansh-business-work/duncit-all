import type { ReactElement } from 'react';
import { VENUE_SMART_FLAGS } from '@duncit/utils';
import type { PlanOffer, PlanPayment, PlanQuote, PlanStatus, PlanUsage } from '../../src/plans/plans.documents';
import { appSettings } from '../insights/insightFixtures';
import { m, q, VENUE } from '../common/floor';
import { renderWithLink, testLogger } from '../pos/render';
import { scriptedLink, type ScriptedAnswer, type SentOperation } from '../pos/scriptedLink';

const { POS, TABLES, REPORTS } = VENUE_SMART_FLAGS;

/** The price list with tables and the counter switched on: Basic and Smart sell, AI Smart Plus waits. */
export const OFFERS: PlanOffer[] = [
  { plan: 'FREE', annual_price_paise: 0, gst_pct: 18, live_features: [TABLES, POS], on_sale: true },
  { plan: 'BASIC', annual_price_paise: 499_900, gst_pct: 18, live_features: [TABLES, POS], on_sale: true },
  { plan: 'SMART', annual_price_paise: 999_900, gst_pct: 18, live_features: [TABLES, POS], on_sale: true },
  { plan: 'AI_SMART_PLUS', annual_price_paise: 1_999_900, gst_pct: 18, live_features: [TABLES, POS], on_sale: false },
];

/** A venue on Free that never chose a plan. */
export const status = (over: Partial<PlanStatus> = {}): PlanStatus => ({
  venue_id: VENUE,
  plan: 'FREE',
  status: 'FREE',
  features: [],
  starts_at: null,
  ends_at: null,
  days_left: null,
  last_plan: null,
  requested_plan: null,
  payment_pending: false,
  ...over,
});

/** A venue on Smart until 18 December 2027. */
export const onSmart = (over: Partial<PlanStatus> = {}): PlanStatus =>
  status({ plan: 'SMART', status: 'ACTIVE', features: [TABLES, POS, REPORTS], starts_at: '2026-12-18T06:30:00.000Z', ends_at: '2027-12-18T06:30:00.000Z', days_left: 365, ...over });

export const quote = (over: Partial<PlanQuote> = {}): PlanQuote => ({
  plan: 'SMART',
  move: 'NEW',
  price_paise: 999_900,
  credit_paise: 0,
  gst_pct: 18,
  gst_paise: 179_982,
  total_paise: 1_179_882,
  ...over,
});

export const payment = (over: Partial<PlanPayment> = {}): PlanPayment => ({
  id: 'pay-1',
  plan: 'SMART',
  total_paise: 1_179_882,
  method: 'BANK_TRANSFER',
  status: 'PAID',
  reference: 'UTR-778',
  note: 'Paid by the owner',
  paid_at: '2026-12-18T06:30:00.000Z',
  starts_at: '2026-12-18T06:30:00.000Z',
  ends_at: '2027-12-18T06:30:00.000Z',
  created_at: '2026-12-17T06:30:00.000Z',
  ...over,
});

export const usage = (over: Partial<PlanUsage> = {}): PlanUsage => ({
  pos_bills: 42,
  pos_sales_paise: 1_250_000,
  qr_orders: 7,
  qr_sales_paise: 310_000,
  tables: 12,
  staff_tasks: 5,
  devices: 2,
  cameras: 1,
  visitors_in: 90,
  visitors_out: 88,
  camera_ai_cost_usd: 0,
  owner_ai: { calls: 3, tokens: 1200, cost_usd: 0.0123, by_area: [{ area: 'Banner', calls: 3, cost_usd: 0.0123 }] },
  ...over,
});

export const CHECKOUT = m({
  startVenuePlanPurchase: { purchase: { id: 'buy-1', status: 'PENDING' }, razorpay_key_id: 'rzp_test', razorpay_order_id: 'order_1', amount_paise: 1_179_882, currency: 'INR' },
});

export const planReads = (held: PlanStatus = status(), payments: PlanPayment[] = []): Record<string, ScriptedAnswer> => ({
  PublicAppSettings: appSettings,
  VenuePlanList: q({ venuePlans: OFFERS }),
  VenuePlanStatus: q({ venuePlanStatus: held }),
  VenuePlanPayments: q({ venuePlanPurchases: payments }),
  VenuePlanQuote: q({ venuePlanQuote: quote() }),
  VenuePlanUsage: q({ venuePlanUsage: usage() }),
});

/** A plan screen with every operation answered by its name, and every sent one recorded. */
export function mountPlans(ui: (logger: ReturnType<typeof testLogger>) => ReactElement, answers: Record<string, ScriptedAnswer> = planReads()) {
  const sent: SentOperation[] = [];
  const logger = testLogger();
  const view = renderWithLink(ui(logger), scriptedLink(answers, sent));
  return { sent, logger, ...view };
}
