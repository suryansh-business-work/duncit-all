import type { VenueDevicePower } from '@modules/venues/venueDevice/venueDevice.constants';

/**
 * Venue Smart POS: the counter's bills, their payments and the kitchen tickets
 * they send. The money goes to the VENUE's own Razorpay account (UPI) or its
 * own drawer and card terminal — nothing here is Duncit revenue, and no
 * settlement, commission, wallet or payout ever reads it.
 *
 * QR food orders (venueFood) stay in their own collection: POS never writes
 * them, and only reads them for the shared Orders board and the sales report.
 */

export const POS_LOG = 'venue-pos';

export const POS_ORDER_SOURCES = ['REGISTER', 'OFFLINE'] as const;
export type PosOrderSource = (typeof POS_ORDER_SOURCES)[number];

export const POS_ORDER_TYPES = ['DINE_IN', 'TAKEAWAY', 'DELIVERY'] as const;
export type PosOrderType = (typeof POS_ORDER_TYPES)[number];

export const POS_ORDER_STATUSES = ['OPEN', 'HELD', 'PAID', 'VOID'] as const;
export type PosOrderStatus = (typeof POS_ORDER_STATUSES)[number];
/** A bill still being worked: the only states lines, discounts and payments may change in. */
export const POS_LIVE_STATUSES: readonly PosOrderStatus[] = ['OPEN', 'HELD'];

export const POS_PAYMENT_METHODS = ['UPI', 'CASH', 'CARD'] as const;
export type PosPaymentMethod = (typeof POS_PAYMENT_METHODS)[number];

export const POS_PAYMENT_STATUSES = ['PENDING', 'CONFIRMED', 'FAILED'] as const;
export type PosPaymentStatus = (typeof POS_PAYMENT_STATUSES)[number];

export const POS_DISCOUNT_KINDS = ['AMOUNT', 'PERCENT', 'COUPON'] as const;
export type PosDiscountKind = (typeof POS_DISCOUNT_KINDS)[number];

export const POS_REFUND_METHODS = ['ORIGINAL_UPI', 'CASH_DRAWER'] as const;
export type PosRefundMethod = (typeof POS_REFUND_METHODS)[number];

/** PROCESSING = sent to Razorpay, waiting for its answer (the sweep asks again). */
export const POS_REFUND_STATUSES = ['PENDING', 'PROCESSING', 'PROCESSED', 'REJECTED', 'FAILED'] as const;
export type PosRefundStatus = (typeof POS_REFUND_STATUSES)[number];
/** Refunds that hold money back from what may still be refunded. */
export const POS_REFUND_HOLDING: readonly PosRefundStatus[] = ['PENDING', 'PROCESSING', 'PROCESSED'];

export const POS_STATIONS = ['BAR', 'KITCHEN'] as const;
export type PosStation = (typeof POS_STATIONS)[number];

export const POS_KOT_STATUSES = ['NEW', 'PREPARING', 'READY', 'SERVED'] as const;
export type PosKotStatus = (typeof POS_KOT_STATUSES)[number];

export const POS_STAFF_ROLES = ['CASHIER', 'MANAGER', 'CHEF', 'WAITER'] as const;
export type PosStaffRole = (typeof POS_STAFF_ROLES)[number];
/** Who may open a shift on a register. */
export const POS_TILL_ROLES: readonly PosStaffRole[] = ['CASHIER', 'MANAGER'];

export const POS_SHIFT_STATUSES = ['OPEN', 'CLOSED'] as const;
export type PosShiftStatus = (typeof POS_SHIFT_STATUSES)[number];

export const POS_PRINTER_TYPES = ['BLUETOOTH', 'NETWORK'] as const;
export const POS_PRINTER_WIDTHS = [58, 80] as const;

/**
 * What each POS call needs from the device actor (venueDevice.constants). The
 * owner and a Venues console editor hold every power; a CAMERA or PROCESSOR
 * holds none of these, so it can never touch a bill or a payment.
 */
export const POS_POWER = {
  /** Bills, KOTs, the POS menu, the register's own reads. */
  billing: 'BILLING',
  /** Taking money and asking for a refund. */
  payments: 'TAKE_PAYMENTS',
  /** Opening and closing the register's shift. */
  shift: 'CLOSE_SHIFT',
  /** The kitchen's board. */
  board: 'VIEW_ORDERS',
  /** Moving a ticket along (KITCHEN, REGISTER, MANAGER). */
  kot: 'UPDATE_ORDER_STATUS',
  /** Staff, registers and their settings: the manager's phone and the owner only. */
  manage: 'MANAGE_DEVICES',
  /** The sales report and the Home numbers. */
  insights: 'VIEW_INSIGHTS',
} as const satisfies Record<string, VenueDevicePower>;

/** Staff PINs: 4 to 6 digits (DIGITS in @duncit/regex), hashed, locked after a run of wrong tries. */
export const POS_PIN_MIN = 4;
export const POS_PIN_MAX = 6;
export const POS_PIN_DIGITS = /^\d+$/;
export const POS_PIN_MAX_ATTEMPTS = 5;
export const POS_PIN_LOCK_MINUTES = 15;

export const POS_LIMITS = {
  staffName: 60,
  registerName: 40,
  registerLocation: 60,
  printerName: 60,
  cardLabel: 40,
  note: 300,
  lineNote: 120,
  reason: 200,
  cardReference: 40,
  search: 40,
  linesPerOrder: 100,
  guests: 200,
  offlineBatch: 50,
  /** A merged bill keeps every line of both; past this it is refused. */
  registersPerVenue: 20,
  staffPerVenue: 200,
  pageSizeMax: 100,
  reportDaysMax: 92,
  /** An order remembers this many applied client operation ids — every retry of a recent one replays. */
  opsKept: 200,
} as const;

/** A UPI QR shown at the counter is good for this long; Razorpay closes it after. */
export const POS_UPI_QR_MINUTES = 15;
/** The sweep: every two minutes, after a minute's grace for the screen that is polling anyway. */
export const POS_SWEEP_INTERVAL_MS = 2 * 60_000;
export const POS_SWEEP_FIRST_DELAY_MS = 90_000;
export const POS_SWEEP_GRACE_MS = 60_000;
export const POS_SWEEP_BATCH = 25;
/** A checkVenuePosUpiPayment asks Razorpay at most this often per payment. */
export const POS_UPI_RECHECK_MS = 3_000;

export const POS_ERROR = {
  conflict: 'POS_CONFLICT',
  closed: 'POS_ORDER_CLOSED',
  approval: 'POS_APPROVAL_REQUIRED',
  pinInvalid: 'POS_PIN_INVALID',
  pinLocked: 'POS_PIN_LOCKED',
  shiftRequired: 'POS_SHIFT_REQUIRED',
  shiftOpen: 'POS_SHIFT_ALREADY_OPEN',
  overpayment: 'POS_OVERPAYMENT',
  refundExceeds: 'POS_REFUND_EXCEEDS',
  gateway: 'POS_PAYMENT_ACCOUNT_MISSING',
  dishUnavailable: 'POS_DISH_UNAVAILABLE',
} as const;
