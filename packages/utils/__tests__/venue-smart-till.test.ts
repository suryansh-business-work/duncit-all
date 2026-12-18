import { describe, expect, it } from 'vitest';
import { VENUE_SMART_POS_BUNDLE } from '../../i18n/src/bundles/venue-smart-pos';
import {
  venuePosDifferenceText,
  venuePosDishByBarcode,
  venuePosEventActor,
  venuePosEventTitle,
  venuePosOpeningChecks,
  venuePosRowsText,
  venuePosScan,
  venuePosShiftRows,
  venuePosTaxText,
  type VenuePosShiftFigures,
} from '../src/venue-smart-till';

/** The real words, so a key the bundle lacks fails here rather than on a screen. */
const t = (key: string, options?: { vars: Record<string, string | number> }): string => {
  const found = key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], VENUE_SMART_POS_BUNDLE);
  if (typeof found !== 'string') throw new Error(`missing copy: ${key}`);
  return Object.entries(options?.vars ?? {}).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), found);
};

const money = (paise: number) => `₹${paise / 100}`;
const format = { money, when: (iso: string) => iso.slice(11, 16) };

describe('venuePosDishByBarcode', () => {
  const cola = { id: 'cola', barcode: '036000291452' };
  const chips = { id: 'chips', barcode: '8901234567890' };
  const tag = { id: 'tag', barcode: 'Shelf-9' };
  const dishes = [{ id: 'chai' }, { id: 'coffee', barcode: null }, cola, chips, tag];

  it('finds the dish by its code, whatever the case or padding', () => {
    expect(venuePosDishByBarcode(dishes, ' 8901234567890\n')).toBe(chips);
    expect(venuePosDishByBarcode(dishes, 'SHELF-9')).toBe(tag);
  });

  it('reads an iPhone’s UPC-A, which arrives with a leading 0, as the same product, both ways round', () => {
    expect(venuePosDishByBarcode(dishes, '0036000291452')).toBe(cola);
    expect(venuePosDishByBarcode([{ id: 'cola', barcode: '0036000291452' }], '036000291452')).toEqual({ id: 'cola', barcode: '0036000291452' });
  });

  it('finds nothing for a blank, an unknown or a partial code, never a dish without a barcode', () => {
    for (const code of ['', '   ', '999', '890123456789']) expect(venuePosDishByBarcode(dishes, code)).toBeNull();
  });
});

describe('venuePosScan', () => {
  const chips = { name: 'Chips', barcode: '111', sold_out: false, available: true };
  const cola = { name: 'Cola', barcode: '222', sold_out: true, available: true };
  const tea = { name: 'Iced tea', barcode: '333', sold_out: false, available: false };
  const scan = (code: string) => venuePosScan(t, [chips, cola, tea], code);

  it('answers the dish to add', () => {
    expect(scan('111')).toEqual({ dish: chips, refusal: null });
  });

  it('says which code is not on the menu, and which dish cannot be sold now', () => {
    expect(scan('999')).toEqual({ dish: null, refusal: expect.stringContaining('999') });
    expect(scan('222')).toEqual({ dish: null, refusal: expect.stringContaining('Cola') });
    expect(scan('333')).toEqual({ dish: null, refusal: expect.stringContaining('Iced tea') });
  });
});

describe('venuePosOpeningChecks', () => {
  const none = { receipt_printer: null, card_terminal: null };

  it('lists nothing for a venue with no devices, printer or card machine', () => {
    expect(venuePosOpeningChecks(t, [], none)).toEqual([]);
    expect(venuePosOpeningChecks(t, [{ role: 'CAMERA', online: false }], none)).toEqual([]);
  });

  it('says how many kitchen and counter devices are online', () => {
    const devices = [
      { role: 'KITCHEN', online: true },
      { role: 'REGISTER', online: true },
      { role: 'REGISTER', online: false },
    ];
    expect(venuePosOpeningChecks(t, devices, none)).toEqual([
      { key: 'kitchen', ok: true, label: 'Kitchen screen', detail: 'Online' },
      { key: 'counter', ok: false, label: 'Counter device', detail: '1 of 2 online' },
    ]);
    expect(venuePosOpeningChecks(t, [{ role: 'KITCHEN', online: false }], none)).toEqual([{ key: 'kitchen', ok: false, label: 'Kitchen screen', detail: 'Offline' }]);
  });

  it('names the printer and card machine, and says only what their settings can tell', () => {
    expect(venuePosOpeningChecks(t, [], { receipt_printer: { name: 'Epson' }, card_terminal: { label: 'HDFC machine', paired: true } })).toEqual([
      { key: 'printer', ok: true, label: 'Receipt printer', detail: 'Epson · Set up' },
      { key: 'card', ok: true, label: 'Card machine', detail: 'HDFC machine · Connected' },
    ]);
    expect(venuePosOpeningChecks(t, [], { receipt_printer: { name: '' }, card_terminal: { label: '', paired: false } })).toEqual([
      { key: 'printer', ok: true, label: 'Receipt printer', detail: 'Set up' },
      { key: 'card', ok: false, label: 'Card machine', detail: 'Not connected' },
    ]);
  });
});

describe('venuePosShiftRows', () => {
  const closed: VenuePosShiftFigures = {
    register_name: 'Front counter',
    cashier_name: 'Asha',
    opened_at: '2026-12-17T09:00:00Z',
    closed_at: '2026-12-17T18:30:00Z',
    order_count: 4,
    opening_cash_paise: 100_000,
    expected_cash_paise: 140_000,
    counted_cash_paise: 135_000,
    difference_paise: -5_000,
    totals: { upi_paise: 80_000, cash_paise: 50_000, card_paise: 20_000, total_paise: 150_000, cash_refunds_paise: 10_000 },
  };

  it('reads a closed shift top to bottom: who, when, sales by method, then the drawer', () => {
    expect(venuePosRowsText('Shift summary', venuePosShiftRows(t, closed, format))).toBe(
      [
        'Shift summary',
        '',
        'Till: Front counter',
        'Cashier: Asha',
        'Opened: 09:00',
        'Closed: 18:30',
        'Paid bills: 4',
        'Total sales: ₹1500',
        'UPI: ₹800',
        'Cash: ₹500',
        'Card: ₹200',
        'Opening cash: ₹1000',
        'Cash refunds: −₹100',
        'Should be in the drawer: ₹1400',
        'Cash counted: ₹1350',
        'Cash check: Short by ₹50',
      ].join('\n'),
    );
  });

  it('leaves out what an open shift does not have yet', () => {
    const open = { ...closed, cashier_name: '', closed_at: null, expected_cash_paise: null, counted_cash_paise: null, difference_paise: null, totals: null };
    expect(venuePosShiftRows(t, open, format).map((row) => row.key)).toEqual(['register', 'opened', 'bills', 'opening']);
  });

  it('lists no refunds when none were paid from the drawer', () => {
    const rows = venuePosShiftRows(t, { ...closed, totals: { ...closed.totals!, cash_refunds_paise: 0 } }, format);
    expect(rows.map((row) => row.key)).not.toContain('refunds');
  });

  it('says whether the cash matches, is short or is extra', () => {
    expect(venuePosDifferenceText(t, 0, money)).toBe('Cash matches');
    expect(venuePosDifferenceText(t, -5_000, money)).toBe('Short by ₹50');
    expect(venuePosDifferenceText(t, 2_000, money)).toBe('₹20 extra');
  });
});

describe('the activity log', () => {
  const event = { type: 'DISCOUNT_APPLIED', actor: 'Counter phone', approved_by: 'Meera', order_no: '#033', amount_paise: 5_000 };

  it('says what happened with the bill and the money, and who did and approved it', () => {
    expect(venuePosEventTitle(t, event, money)).toBe('Discount given · #033 · ₹50');
    expect(venuePosEventActor(t, event)).toBe('Counter phone, approved by Meera');
  });

  it('leaves out a bill, an amount or an approver that is not there, and keeps an amount of 0', () => {
    const plain = { type: 'STAFF_PIN_SET', actor: 'Owner', approved_by: null, order_no: null, amount_paise: null };
    expect(venuePosEventTitle(t, plain, money)).toBe('Staff PIN set');
    expect(venuePosEventActor(t, plain)).toBe('Owner');
    expect(venuePosEventTitle(t, { ...plain, type: 'SHIFT_OPENED', amount_paise: 0 }, money)).toBe('Till opened · ₹0');
  });
});

describe('venuePosTaxText', () => {
  it('says whether GST is in the price, added on top, or not charged', () => {
    expect(venuePosTaxText(t, 'INCLUSIVE', 5)).toBe('GST 5%, already in your prices.');
    expect(venuePosTaxText(t, 'EXCLUSIVE', 18)).toBe('GST 18%, added to the bill.');
    expect(venuePosTaxText(t, 'EXCLUSIVE', 0)).toBe('No GST is charged.');
  });
});
