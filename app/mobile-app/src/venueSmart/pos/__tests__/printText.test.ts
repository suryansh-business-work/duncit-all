import {
  FoodTaxMode,
  VenueFoodStation,
  VenuePosDiscountKind,
  VenuePosOrderType,
  VenuePosPaymentMethod,
  VenuePosPaymentStatus,
} from '@/generated/graphql/graphql';

import { billTickets, kotText, receiptText, testReceiptText } from '../printText';
import { BILL, CHAI_LINE, CONFIRMED_UPI, LATTE_LINE, PAID_BILL } from '../__fixtures__/pos';

/** Answers the key, with its vars when there are any, so a test can see which message was picked. */
const t = (key: string, options?: { vars: Record<string, string | number> }) =>
  options ? `${key} ${JSON.stringify(options.vars)}` : key;

describe('billTickets', () => {
  it('groups the sent, kept lines by kitchen ticket in the order they were sent', () => {
    const second = { ...CHAI_LINE, id: 'l3', kot_id: 'k2' };
    const again = { ...CHAI_LINE, id: 'l4', name: 'Samosa' };
    const voided = { ...CHAI_LINE, id: 'l5', voided: true };
    const lines = [CHAI_LINE, LATTE_LINE, second, again, voided];
    expect(billTickets({ lines })).toEqual([
      { kotId: 'k1', lines: [CHAI_LINE, again] },
      { kotId: 'k2', lines: [second] },
    ]);
  });

  it('has no ticket for a sent line the server gave no ticket to', () => {
    expect(billTickets({ lines: [{ ...LATTE_LINE, sent: true }] })).toEqual([]);
  });
});

describe('testReceiptText', () => {
  it('prints the till, its paper width and one plain line; a till with no name yet leaves it out', () => {
    expect(testReceiptText(t, ' Bar ', '58')).toBe(
      'venueSmartPos.testReceipt.title\nBar\nvenueSmartPos.testReceipt.width {"mm":"58"}\n\nvenueSmartPos.testReceipt.body',
    );
    expect(testReceiptText(t, ' ', '80').split('\n')).toHaveLength(4);
  });
});

describe('kotText', () => {
  it('heads the ticket with its number and station, then the bill and each item with its choices', () => {
    const kot = {
      id: 'k1',
      kot_no: 'K-12',
      order_no: '#033',
      order_type: VenuePosOrderType.DineIn,
      table_label: 'Table 2',
      station: VenueFoodStation.Bar,
      note: null,
      lines: [
        { line_id: 'l1', name: 'Masala chai', size: null, modifiers: [], note: null, qty: 2 },
        {
          line_id: 'l2',
          name: 'Latte',
          size: 'Large',
          modifiers: ['Oat'],
          note: 'No sugar',
          qty: 1,
        },
      ],
    };
    expect(kotText(t, kot).split('\n')).toEqual([
      'venueSmartPos.kot.heading {"no":"K-12","station":"venueSmartPos.kot.station.BAR"}',
      'venueSmartPos.bill.titleWithTable {"no":"#033","table":"Table 2"} · venueSmartPos.type.DINE_IN',
      '',
      'venueSmartPos.bill.line {"qty":2,"name":"Masala chai"}',
      'venueSmartPos.bill.line {"qty":1,"name":"Latte"}',
      '   Large · Oat · No sugar',
    ]);
    const noted = kotText(t, { ...kot, note: 'Serve together' }).split('\n');
    expect(noted[2]).toBe('venueSmartOrders.card.note {"note":"Serve together"}');
    expect(noted).toHaveLength(7);
  });
});

describe('receiptText', () => {
  it('sets out the venue, items, totals and each confirmed payment with its change', () => {
    const failed = { ...CONFIRMED_UPI, id: 'p9', status: VenuePosPaymentStatus.Failed };
    const bill = { ...PAID_BILL, payments: [...PAID_BILL.payments, failed] };
    expect(receiptText(t, bill).split('\n')).toEqual([
      'Blue Door Cafe',
      'Hazratganj',
      'Front counter',
      'venueSmartPos.bill.titleWithTable {"no":"#033","table":"Table 2"}',
      '',
      'venueSmartPos.bill.line {"qty":2,"name":"Masala chai"}: ₹120',
      'venueSmartPos.bill.line {"qty":1,"name":"Latte"}',
      '   Large · Oat · No sugar: ₹220',
      '',
      'venueSmartPos.bill.subtotal: ₹340',
      'venueSmartPos.bill.tax: ₹17',
      'venueSmartPos.bill.total: ₹357',
      'venueSmartPos.method.UPI: ₹200',
      'venueSmartPos.method.CASH: ₹157',
      'venueSmartPos.receipt.change {"change":"₹43"}',
    ]);
  });

  it('names the coupon behind a discount, says the tax was included, and adds what was refunded', () => {
    const bill = {
      ...PAID_BILL,
      lines: [CHAI_LINE, { ...LATTE_LINE, voided: true }],
      discount: {
        kind: VenuePosDiscountKind.Amount,
        value: 2_000,
        coupon_code: 'CHAI20',
        reason: 'Coupon',
      },
      discount_paise: 2_000,
      tax_mode: FoodTaxMode.Inclusive,
      refunded_paise: 5_000,
      payments: [{ ...CONFIRMED_UPI, method: VenuePosPaymentMethod.Card }],
    };
    const text = receiptText(t, bill);
    expect(text).not.toContain('Latte');
    expect(text).toContain('venueSmartPos.receipt.coupon {"code":"CHAI20"}: −₹20');
    expect(text).toContain('venueSmartPos.bill.taxIncluded: ₹17');
    expect(text).toContain('venueSmartPos.method.CARD: ₹200');
    expect(text.endsWith('venueSmartPos.bill.refunded: ₹50')).toBe(true);
  });

  it('calls a discount with no coupon a discount, and leaves out a tax of nothing', () => {
    const bill = {
      ...BILL,
      discount: {
        kind: VenuePosDiscountKind.Percent,
        value: 10,
        coupon_code: null,
        reason: 'Regular',
      },
      discount_paise: 3_400,
      tax_paise: 0,
    };
    const text = receiptText(t, bill);
    expect(text).toContain('venueSmartPos.bill.discount: −₹34');
    expect(text).not.toContain('venueSmartPos.bill.tax');
  });

  it('starts with the bill when the receipt has no venue details', () => {
    const text = receiptText(t, { ...BILL, table_label: null, receipt: null, payments: [] });
    expect(text.split('\n')[0]).toBe('#033');
    expect(text).toContain('venueSmartPos.bill.total: ₹357');
  });
});
