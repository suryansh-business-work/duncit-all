/**
 * The server's shapes for the owner's counter, kitchen board and POS settings
 * suites, with the __typename Apollo's cache needs read from the server SDL so
 * they can never drift, and the flag list.
 */
import { getNamedType, isObjectType, type GraphQLObjectType } from 'graphql';
import { VENUE_SMART_FLAGS, type VenueSmartFlagKey } from '@duncit/utils';
import { serverSchema } from './schema-mock';

export const VENUE_ID = 'venue-1';

function addTypenames(type: GraphQLObjectType, value: unknown): unknown {
  if (Array.isArray(value)) return value.map((each) => addTypenames(type, each));
  if (value === null || typeof value !== 'object') return value;
  const fields = type.getFields();
  const out: Record<string, unknown> = { __typename: type.name };
  for (const [key, each] of Object.entries(value)) {
    const field = fields[key];
    const named = field ? getNamedType(field.type) : null;
    out[key] = named && isObjectType(named) ? addTypenames(named, each) : each;
  }
  return out;
}

/** An operation's answer with every object's __typename, as the server would send it. */
export function typed(root: 'Query' | 'Mutation', data: Record<string, unknown>): Record<string, unknown> {
  const schema = serverSchema();
  const type = root === 'Query' ? schema?.getQueryType() : schema?.getMutationType();
  if (!type) throw new Error('server schema not found');
  const out = addTypenames(type, data) as Record<string, unknown>;
  delete out.__typename;
  return out;
}

export const q = (data: Record<string, unknown>) => typed('Query', data);
export const m = (data: Record<string, unknown>) => typed('Mutation', data);

/** A failed call as Apollo hands it to the page (its first GraphQL error's code). */
export const gqlError = (code: string, message = code) => Object.assign(new Error(message), { errors: [{ message, extensions: { code } }] });

/** A failed answer for the scripted link: the server refused with this code. */
export const serverError = (code: string, message = code) => Object.assign(new Error(message), { extensions: { code } });

export const register = (over: Record<string, unknown> = {}) => ({
  id: 'reg-1',
  name: 'Front counter',
  location: 'By the door',
  active: true,
  open_shift_id: 'shift-1',
  settings: { manager_approval: true, print_receipt_after_payment: false, barcode_scanner: false, receipt_printer: null, card_terminal: null },
  ...over,
});

export const chai = {
  id: 'd-chai',
  name: 'Masala chai',
  category: 'Hot drinks',
  image_url: null,
  barcode: null,
  price_paise: 2000,
  station: 'KITCHEN',
  available: true,
  sold_out: false,
  sizes: [],
  modifier_groups: [],
};

export const coffee = {
  id: 'd-coffee',
  name: 'Cold coffee',
  category: 'Cold drinks',
  image_url: null,
  barcode: null,
  price_paise: 12000,
  station: 'BAR',
  available: true,
  sold_out: false,
  sizes: [
    { name: 'Regular', price_paise: 12000 },
    { name: 'Large', price_paise: 15000 },
  ],
  modifier_groups: [
    { name: 'Milk', required: true, choose: 'ONE', options: [{ name: 'Dairy', price_paise: 0 }, { name: 'Oat', price_paise: 3000 }] },
    { name: 'Extras', required: false, choose: 'MANY', options: [{ name: 'Ice cream', price_paise: 4000 }, { name: 'Syrup', price_paise: 2000 }] },
  ],
};

export const soldOut = { ...chai, id: 'd-samosa', name: 'Samosa', category: 'Snacks', sold_out: true };

export const menu = (over: Record<string, unknown> = {}) => ({ venue_id: VENUE_ID, currency_symbol: '₹', dishes: [chai, coffee, soldOut], ...over });

export const line = (over: Record<string, unknown> = {}) => ({
  id: 'l-1',
  dish_id: 'd-chai',
  name: 'Masala chai',
  size: null,
  modifiers: [],
  note: null,
  qty: 2,
  line_paise: 4000,
  station: 'KITCHEN',
  kot_id: null,
  sent: false,
  voided: false,
  ...over,
});

export const payment = (over: Record<string, unknown> = {}) => ({
  id: 'p-1',
  method: 'CASH',
  amount_paise: 4000,
  status: 'CONFIRMED',
  qr_image_url: null,
  qr_close_by: null,
  change_paise: null,
  line_ids: [],
  ...over,
});

export const refund = (over: Record<string, unknown> = {}) => ({
  id: 'r-1',
  amount_paise: 1000,
  reason: 'Cold tea',
  method: 'CASH_DRAWER',
  status: 'PENDING',
  requested_at: '2026-12-17T10:00:00.000Z',
  reject_reason: null,
  ...over,
});

export const order = (over: Record<string, unknown> = {}) => ({
  id: 'o-1',
  order_no: 'B-101',
  type: 'DINE_IN',
  table_id: null,
  table_label: null,
  guests: 2,
  note: null,
  status: 'OPEN',
  register_id: 'reg-1',
  lines: [line()],
  subtotal_paise: 4000,
  discount: null,
  discount_paise: 0,
  tax_paise: 0,
  total_paise: 4000,
  paid_paise: 0,
  pending_paise: 0,
  due_paise: 4000,
  refunded_paise: 0,
  refund_requested_paise: 0,
  payments: [],
  refunds: [],
  version: 1,
  created_at: '2026-12-17T09:30:00.000Z',
  paid_at: null,
  receipt: { venue_name: 'Blue Kettle', venue_area: 'Koregaon Park', register_name: 'Front counter', currency_symbol: '₹' },
  ...over,
});

export const row = (over: Record<string, unknown> = {}) => ({
  id: 'o-1',
  order_no: 'B-101',
  type: 'DINE_IN',
  table_label: null,
  status: 'OPEN',
  total_paise: 4000,
  due_paise: 4000,
  created_at: '2026-12-17T09:30:00.000Z',
  ...over,
});

export const orderList = (items: Record<string, unknown>[] = [], counts = { open: items.length, held: 0, paid: 0, void: 0 }) => ({
  items,
  total: items.length,
  counts,
});

export const shift = (over: Record<string, unknown> = {}) => ({
  id: 'shift-1',
  register_id: 'reg-1',
  register_name: 'Front counter',
  cashier_name: 'Asha Rao',
  status: 'OPEN',
  opening_cash_paise: 50000,
  opened_at: '2026-12-17T08:00:00.000Z',
  closed_at: null,
  order_count: 1,
  totals: { upi_paise: 0, cash_paise: 4000, card_paise: 0, total_paise: 4000, cash_refunds_paise: 0 },
  pending_upi: 0,
  expected_cash_paise: 54000,
  counted_cash_paise: null,
  difference_paise: null,
  ...over,
});

export const staff = (over: Record<string, unknown> = {}) => ({
  id: 's-1',
  name: 'Ravi Kumar',
  role: 'MANAGER',
  active: true,
  pin_set: true,
  pin_locked_until: null,
  ...over,
});

export const kot = (over: Record<string, unknown> = {}) => ({
  id: 'k-1',
  kot_no: 'K-7',
  station: 'KITCHEN',
  status: 'NEW',
  table_label: 'T4',
  order_no: 'B-101',
  note: null,
  lines: [{ line_id: 'l-1', name: 'Masala chai', size: null, modifiers: ['Less sugar'], note: 'Hot', qty: 2 }],
  ...over,
});

export const table = (over: Record<string, unknown> = {}) => ({ id: 't-1', label: 'T1', floor: '', seats: 4, status: 'AVAILABLE', active: true, ...over });

/** The public flag list with exactly these Venue Smart flags on. */
export const flagsOn = (...keys: VenueSmartFlagKey[]) => ({
  PublicFeatureFlags: q({
    publicFeatureFlags: Object.values(VENUE_SMART_FLAGS).map((key) => ({ key, enabled: keys.includes(key) })),
  }),
});

export const ALL_POS_FLAGS: VenueSmartFlagKey[] = [
  VENUE_SMART_FLAGS.POS,
  VENUE_SMART_FLAGS.POS_UPI,
  VENUE_SMART_FLAGS.POS_CARD,
  VENUE_SMART_FLAGS.POS_DISCOUNTS,
  VENUE_SMART_FLAGS.POS_REFUNDS,
  VENUE_SMART_FLAGS.TABLES,
  VENUE_SMART_FLAGS.KITCHEN_ORDERS,
  VENUE_SMART_FLAGS.REPORTS,
];

/** The counter's first reads: its registers, its menu and an empty bill list. */
export const counterReads = (registers: Record<string, unknown>[] = [register()]) => ({
  WebPosRegisters: q({ venueRegisters: registers }),
  WebPosMenu: q({ venuePosMenu: menu() }),
  WebPosOrders: q({ venuePosOrders: orderList() }),
});
