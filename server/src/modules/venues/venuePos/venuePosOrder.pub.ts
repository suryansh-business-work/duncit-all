import { POS_REFUND_HOLDING } from './venuePos.constants';
import { iso } from './venuePos.shared';
import { confirmedPaise } from './venuePosOrder.lines';
import type { IPosPayment, IPosRefund, IVenuePosOrder } from './venuePosOrder.model';

/** A bill as the register reads it. Money is whole paise. */

const toPaymentPub = (payment: IPosPayment) => ({
  id: payment._id.toHexString(),
  method: payment.method,
  amount_paise: payment.amount_paise,
  status: payment.status,
  client_op_id: payment.client_op_id,
  line_ids: payment.line_ids.map((id) => id.toHexString()),
  shift_id: payment.shift_id.toHexString(),
  // The QR is only worth showing while it can still be paid.
  qr_image_url: payment.status === 'PENDING' ? payment.razorpay_qr_image_url || null : null,
  qr_close_by: payment.status === 'PENDING' ? iso(payment.qr_close_by) : null,
  razorpay_payment_id: payment.razorpay_payment_id || null,
  tendered_paise: payment.tendered_paise ?? null,
  change_paise: payment.change_paise ?? null,
  card_reference: payment.card_reference || null,
  recorded_by: payment.recorded_by,
  failed_reason: payment.failed_reason || null,
  created_at: payment.created_at.toISOString(),
  confirmed_at: iso(payment.confirmed_at),
});

const toRefundPub = (refund: IPosRefund) => ({
  id: refund._id.toHexString(),
  amount_paise: refund.amount_paise,
  reason: refund.reason,
  method: refund.method,
  payment_id: refund.payment_id ? refund.payment_id.toHexString() : null,
  allocation: refund.allocation.map((each) => ({ line_id: each.line_id.toHexString(), qty: each.qty })),
  status: refund.status,
  requested_by: refund.requested_by,
  requested_at: refund.requested_at.toISOString(),
  decided_by: refund.decided_by || null,
  approved_by_staff_id: refund.approved_by_staff_id ? refund.approved_by_staff_id.toHexString() : null,
  decided_at: iso(refund.decided_at),
  reject_reason: refund.reject_reason || null,
  processed_at: iso(refund.processed_at),
});

const sumOf = (values: number[]) => values.reduce((total, value) => total + value, 0);

export function toPosOrderPub(order: IVenuePosOrder) {
  const paid = confirmedPaise(order);
  const pending = sumOf(order.payments.filter((p) => p.status === 'PENDING').map((p) => p.amount_paise));
  return {
    id: order._id.toHexString(),
    venue_id: order.venue_id.toHexString(),
    order_no: order.order_no,
    source: order.source,
    local_no: order.local_no || null,
    type: order.type,
    table_id: order.table_id ? order.table_id.toHexString() : null,
    table_label: order.table_label || null,
    guests: order.guests,
    register_id: order.register_id.toHexString(),
    shift_id: order.shift_id.toHexString(),
    lines: order.lines.map((line) => ({
      id: line._id.toHexString(),
      dish_id: line.dish_id.toHexString(),
      name: line.name,
      size: line.size || null,
      modifiers: line.modifiers.map((each) => ({ group: each.group, name: each.name, price_paise: each.price_paise })),
      note: line.note || null,
      qty: line.qty,
      unit_paise: line.unit_paise,
      line_paise: line.line_paise,
      station: line.station,
      kot_id: line.kot_id ? line.kot_id.toHexString() : null,
      sent: Boolean(line.kot_id),
      voided: line.voided,
    })),
    subtotal_paise: order.subtotal_paise,
    discount: order.discount
      ? {
          kind: order.discount.kind,
          value: order.discount.value,
          coupon_code: order.discount.coupon_code || null,
          amount_paise: order.discount.amount_paise,
          reason: order.discount.reason,
          applied_by: order.discount.applied_by,
          approved_by_staff_id: order.discount.approved_by_staff_id ? order.discount.approved_by_staff_id.toHexString() : null,
          approved_at: iso(order.discount.approved_at),
        }
      : null,
    discount_paise: order.discount_paise,
    tax_mode: order.tax_mode,
    gst_pct: order.gst_pct,
    taxable_paise: order.taxable_paise,
    tax_paise: order.tax_paise,
    total_paise: order.total_paise,
    paid_paise: paid,
    pending_paise: pending,
    due_paise: Math.max(0, order.total_paise - paid - pending),
    refunded_paise: sumOf(order.refunds.filter((r) => r.status === 'PROCESSED').map((r) => r.amount_paise)),
    refund_requested_paise: sumOf(order.refunds.filter((r) => POS_REFUND_HOLDING.includes(r.status) && r.status !== 'PROCESSED').map((r) => r.amount_paise)),
    status: order.status,
    held_at: iso(order.held_at),
    held_by: order.held_by || null,
    payments: order.payments.map(toPaymentPub),
    refunds: order.refunds.map(toRefundPub),
    paid_at: iso(order.paid_at),
    voided_at: iso(order.voided_at),
    void_reason: order.void_reason || null,
    merged_into: order.merged_into ? order.merged_into.toHexString() : null,
    note: order.note || null,
    created_by: order.created_by,
    version: order.version,
    created_at: order.created_at.toISOString(),
    updated_at: order.updated_at.toISOString(),
  };
}

export type PosOrderPub = ReturnType<typeof toPosOrderPub>;
