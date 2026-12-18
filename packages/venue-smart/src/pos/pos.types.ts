import type {
  VenueFoodStation,
  VenueKotStatus,
  VenuePosDiscountKind,
  VenuePosOrderStatus,
  VenuePosOrderType,
  VenuePosPaymentMethod,
  VenuePosPaymentStatus,
  VenuePosRefundMethod,
  VenuePosRefundStatus,
  VenuePrinterType,
  VenueShiftStatus,
  VenueStaffRole,
  VenueTableStatus,
} from '@duncit/gql-types';

/** The shapes the counter reads — only the fields its pages show (venuePos.schema.ts). */

export interface PosRegister {
  id: string;
  name: string;
  location: string;
  active: boolean;
  open_shift_id: string | null;
  settings: {
    manager_approval: boolean;
    print_receipt_after_payment: boolean;
    barcode_scanner: boolean;
    receipt_printer: { type: VenuePrinterType; width: number; name: string } | null;
    card_terminal: { label: string; paired: boolean } | null;
  };
}

export interface PosModifierOption {
  name: string;
  price_paise: number;
}

export interface PosDish {
  id: string;
  name: string;
  category: string;
  image_url: string | null;
  barcode: string | null;
  price_paise: number;
  station: VenueFoodStation;
  available: boolean;
  sold_out: boolean;
  sizes: { name: string; price_paise: number }[];
  modifier_groups: { name: string; required: boolean; choose: 'ONE' | 'MANY'; options: PosModifierOption[] }[];
}

export interface PosMenu {
  venue_id: string;
  currency_symbol: string;
  dishes: PosDish[];
}

export interface PosLine {
  id: string;
  dish_id: string;
  name: string;
  size: string | null;
  modifiers: { group: string; name: string; price_paise: number }[];
  note: string | null;
  qty: number;
  line_paise: number;
  station: VenueFoodStation;
  kot_id: string | null;
  sent: boolean;
  voided: boolean;
}

export interface PosPayment {
  id: string;
  method: VenuePosPaymentMethod;
  amount_paise: number;
  status: VenuePosPaymentStatus;
  qr_image_url: string | null;
  qr_close_by: string | null;
  change_paise: number | null;
  /** The bill's items this payment was for, when the guests split it by item. */
  line_ids: string[];
}

export interface PosRefund {
  id: string;
  amount_paise: number;
  reason: string;
  method: VenuePosRefundMethod;
  status: VenuePosRefundStatus;
  requested_at: string;
  reject_reason: string | null;
}

export interface PosOrder {
  id: string;
  order_no: string;
  type: VenuePosOrderType;
  table_id: string | null;
  table_label: string | null;
  guests: number;
  /** For the kitchen, about the whole order. */
  note: string | null;
  status: VenuePosOrderStatus;
  register_id: string;
  lines: PosLine[];
  subtotal_paise: number;
  discount: { kind: VenuePosDiscountKind; value: number; coupon_code: string | null; reason: string } | null;
  discount_paise: number;
  tax_paise: number;
  total_paise: number;
  paid_paise: number;
  pending_paise: number;
  due_paise: number;
  refunded_paise: number;
  refund_requested_paise: number;
  payments: PosPayment[];
  refunds: PosRefund[];
  version: number;
  created_at: string;
  /** Only on the one-bill read. */
  paid_at?: string | null;
  /** What the receipt prints besides the bill; only on the one-bill read. */
  receipt?: PosReceipt | null;
}

export interface PosReceipt {
  venue_name: string;
  venue_area: string | null;
  register_name: string;
  currency_symbol: string;
}

export interface PosOrderRow {
  id: string;
  order_no: string;
  type: VenuePosOrderType;
  table_label: string | null;
  status: VenuePosOrderStatus;
  total_paise: number;
  due_paise: number;
  created_at: string;
}

export interface PosOrderList {
  items: PosOrderRow[];
  total: number;
  counts: { open: number; held: number; paid: number; void: number };
}

export interface PosShift {
  id: string;
  register_id: string;
  register_name: string;
  cashier_name: string;
  status: VenueShiftStatus;
  opening_cash_paise: number;
  opened_at: string;
  closed_at: string | null;
  /** Bills paid on this shift. */
  order_count: number;
  totals: { upi_paise: number; cash_paise: number; card_paise: number; total_paise: number; cash_refunds_paise: number } | null;
  pending_upi: number;
  expected_cash_paise: number | null;
  counted_cash_paise: number | null;
  difference_paise: number | null;
}

export interface PosStaff {
  id: string;
  name: string;
  role: VenueStaffRole;
  active: boolean;
  pin_set: boolean;
  pin_locked_until: string | null;
}

export interface PosKot {
  id: string;
  kot_no: string;
  station: VenueFoodStation;
  status: VenueKotStatus;
  table_label: string | null;
  order_no: string;
  note: string | null;
  lines: { line_id: string; name: string; size: string | null; modifiers: string[]; note: string | null; qty: number }[];
}

export interface PosTable {
  id: string;
  label: string;
  floor: string;
  seats: number;
  status: VenueTableStatus;
  active: boolean;
}

/** A manager's PIN for a step the server wants approved. Never logged, never kept. */
export interface PosApproval {
  staff_id: string;
  pin: string;
}
