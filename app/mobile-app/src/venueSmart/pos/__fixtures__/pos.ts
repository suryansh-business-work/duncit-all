import {
  FoodTaxMode,
  VenueFoodModifierChoice,
  VenuePosOrderStatus,
  VenuePosOrderType,
  VenuePosPaymentMethod,
  VenuePosPaymentStatus,
  VenuePosRefundMethod,
  VenuePosRefundStatus,
  VenueShiftStatus,
  VenueStaffRole,
  VenueTableStatus,
  type VsPosMenuQuery,
  type VsPosRegisterFragment,
  type VsPosShiftFragment,
  type VsPosStaffMemberFragment,
} from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';

import type { PosBillView } from '../useBill';

/** The server refusing with a POS code and its plain sentence. */
export const refusal = (code: string, message = 'server-refusal') =>
  new ApiError(message, 200, { code });

type Answer = unknown;

/** The client op ids a list of sent writes carried, in order. */
export const opIdsOf = (calls: readonly unknown[]) =>
  calls.map((call) => (call as { input: { client_op_id: string } }).input.client_op_id);

/**
 * A mocked graphqlRequest answering by document: a value, an Error to reject
 * with, or a function of the variables (which may throw). A document with no
 * answer never settles, so a screen stays loading.
 */
export function serveFrom(answers: Map<unknown, Answer>) {
  return (doc: unknown, vars: unknown) => {
    if (!answers.has(doc)) return new Promise(() => undefined);
    const answer = answers.get(doc);
    if (answer instanceof Error) return Promise.reject(answer);
    return Promise.resolve().then(() =>
      typeof answer === 'function' ? (answer as (input: unknown) => unknown)(vars) : answer,
    );
  };
}

export const REGISTER: VsPosRegisterFragment = {
  id: 'reg1',
  name: 'Front counter',
  location: 'By the door',
  active: true,
  open_shift_id: null,
  settings: {
    manager_approval: true,
    barcode_scanner: false,
    print_receipt_after_payment: false,
    receipt_printer: null,
    card_terminal: null,
  },
};

export const SHIFT: VsPosShiftFragment = {
  id: 'sh1',
  register_id: 'reg1',
  register_name: 'Front counter',
  cashier_name: 'Asha',
  status: VenueShiftStatus.Open,
  opening_cash_paise: 100_000,
  opened_at: '2026-12-17T09:00:00Z',
  closed_at: null,
  order_count: 4,
  pending_upi: 0,
  expected_cash_paise: 150_000,
  counted_cash_paise: null,
  difference_paise: null,
  unsynced_offline_at_close: 0,
  totals: {
    upi_paise: 80_000,
    cash_paise: 50_000,
    card_paise: 20_000,
    total_paise: 150_000,
    cash_refunds_paise: 0,
  },
};

export const MANAGER: VsPosStaffMemberFragment = {
  id: 'st1',
  name: 'Meera',
  role: VenueStaffRole.Manager,
  active: true,
  pin_set: true,
  pin_locked_until: null,
};

export const CASHIER: VsPosStaffMemberFragment = {
  id: 'st2',
  name: 'Ravi',
  role: VenueStaffRole.Cashier,
  active: true,
  pin_set: true,
  pin_locked_until: null,
};

export const CHEF: VsPosStaffMemberFragment = {
  id: 'st3',
  name: 'Kabir',
  role: VenueStaffRole.Chef,
  active: true,
  pin_set: false,
  pin_locked_until: null,
};

export const STAFF = { venueStaffMembers: [MANAGER, CASHIER, CHEF] };

/** A free four-seat table on the ground floor, as the table picker reads it. */
export const TABLE = {
  id: 't1',
  label: 'T2',
  floor: 'Ground',
  seats: 4,
  status: VenueTableStatus.Available,
  active: true,
};

type Dish = VsPosMenuQuery['venuePosMenu']['dishes'][number];

/** A plain dish: tapped straight onto the bill. */
export const CHAI: Dish = {
  id: 'd1',
  name: 'Masala chai',
  category: 'Drinks',
  image_url: null,
  barcode: null,
  price_paise: 6_000,
  available: true,
  sold_out: false,
  sizes: [],
  modifier_groups: [],
};

type Group = Dish['modifier_groups'][number];

/** A required one-choice group. */
export const MILK: Group = {
  name: 'Milk',
  required: true,
  choose: VenueFoodModifierChoice.One,
  options: [
    { name: 'Dairy', price_paise: 0 },
    { name: 'Oat', price_paise: 4_000 },
  ],
};

/** An optional many-choice group. */
export const EXTRAS: Group = {
  name: 'Extras',
  required: false,
  choose: VenueFoodModifierChoice.Many,
  options: [
    { name: 'Extra shot', price_paise: 3_000 },
    { name: 'Vanilla', price_paise: 2_000 },
  ],
};

/** A dish with sizes, a required one-choice group and an optional many-choice group. */
export const LATTE: Dish = {
  id: 'd2',
  name: 'Latte',
  category: 'Drinks',
  image_url: null,
  barcode: null,
  price_paise: 15_000,
  available: true,
  sold_out: false,
  sizes: [
    { name: 'Regular', price_paise: 15_000 },
    { name: 'Large', price_paise: 18_000 },
  ],
  modifier_groups: [MILK, EXTRAS],
};

export const SOLD_OUT: Dish = {
  ...CHAI,
  id: 'd3',
  name: 'Paneer roll',
  category: 'Food',
  price_paise: 12_000,
  sold_out: true,
};

export const MENU = {
  venuePosMenu: {
    tax_mode: FoodTaxMode.Exclusive,
    gst_pct: 5,
    currency_symbol: '₹',
    dishes: [CHAI, LATTE, SOLD_OUT],
  },
};

type Line = PosBillView['lines'][number];

/** Two chai, already sent to the kitchen. */
export const CHAI_LINE: Line = {
  id: 'l1',
  dish_id: 'd1',
  name: 'Masala chai',
  size: null,
  modifiers: [],
  note: null,
  qty: 2,
  line_paise: 12_000,
  sent: true,
  voided: false,
  kot_id: 'k1',
};

/** One large oat latte, not sent yet. */
export const LATTE_LINE: Line = {
  id: 'l2',
  dish_id: 'd2',
  name: 'Latte',
  size: 'Large',
  modifiers: [{ group: 'Milk', name: 'Oat' }],
  note: 'No sugar',
  qty: 1,
  line_paise: 22_000,
  sent: false,
  voided: false,
  kot_id: null,
};

/** An open dine-in bill: two chai sent to the kitchen, one latte not yet. */
export const BILL: PosBillView = {
  id: 'o1',
  order_no: '#033',
  type: VenuePosOrderType.DineIn,
  table_id: 't1',
  table_label: 'Table 2',
  register_id: 'reg1',
  status: VenuePosOrderStatus.Open,
  version: 3,
  guests: 1,
  note: null,
  lines: [CHAI_LINE, LATTE_LINE],
  subtotal_paise: 34_000,
  discount: null,
  discount_paise: 0,
  tax_mode: FoodTaxMode.Exclusive,
  gst_pct: 5,
  tax_paise: 1_700,
  total_paise: 35_700,
  paid_paise: 0,
  pending_paise: 0,
  due_paise: 35_700,
  refunded_paise: 0,
  refund_requested_paise: 0,
  payments: [],
  refunds: [],
  void_reason: null,
  paid_at: null,
  receipt: {
    venue_name: 'Blue Door Cafe',
    venue_area: 'Hazratganj',
    register_name: 'Front counter',
    currency_symbol: '₹',
  },
};

export const CONFIRMED_UPI = {
  id: 'p1',
  method: VenuePosPaymentMethod.Upi,
  amount_paise: 20_000,
  status: VenuePosPaymentStatus.Confirmed,
  tendered_paise: null,
  change_paise: null,
  qr_image_url: null,
  failed_reason: null,
  line_ids: [],
};

const CONFIRMED_CASH = {
  id: 'p2',
  method: VenuePosPaymentMethod.Cash,
  amount_paise: 15_700,
  status: VenuePosPaymentStatus.Confirmed,
  tendered_paise: 20_000,
  change_paise: 4_300,
  qr_image_url: null,
  failed_reason: null,
  line_ids: [],
};

/** The same bill, paid by UPI and cash, every line sent. */
export const PAID_BILL: PosBillView = {
  ...BILL,
  status: VenuePosOrderStatus.Paid,
  version: 6,
  lines: BILL.lines.map((line) => ({ ...line, sent: true })),
  paid_paise: 35_700,
  due_paise: 0,
  payments: [CONFIRMED_UPI, CONFIRMED_CASH],
  paid_at: '2026-12-17T10:00:00Z',
};

export const PENDING_REFUND = {
  id: 'rf1',
  amount_paise: 5_000,
  reason: 'Cold coffee',
  method: VenuePosRefundMethod.OriginalUpi,
  status: VenuePosRefundStatus.Pending,
};
