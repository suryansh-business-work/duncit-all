import {
  FoodTaxMode,
  VenuePosDiscountKind,
  VenuePosOrderStatus,
  VenuePosOrderType,
  VenuePosPaymentMethod,
  VenuePosPaymentStatus,
  VenuePosRefundMethod,
  VenuePrinterType,
  VenueStaffRole,
} from '@/generated/graphql/graphql';
import { ApiError } from '@/utils/errors';

import { optionalRupees, reasonText, requiredRupees } from '../amountRules';
import { billTitle, statusLabel, typeLabel } from '../billText';
import { cashSuggestions, changeFor } from '../cashMath';
import { couponCode, discountPreview, discountSchema, discountValue } from '../discount';
import { lineDetail } from '../lineDetail';
import { money, paiseToRupeesText, rupeesToPaise, toPaise } from '../money';
import { approvalSchema, pinSchema } from '../pinRules';
import { isPinRefused, isPosOff, needsApproval } from '../posErrors';
import { refundable, refundMethods, refundSchema } from '../refund';
import {
  pinFormSchema,
  registerDefaults,
  registerSchema,
  staffSchema,
  toRegisterInput,
} from '../setupForms';
import {
  closedDifference,
  countedDifference,
  differenceKey,
  expectedCash,
  shiftTotals,
} from '../shiftMath';
import { BILL, CONFIRMED_UPI, PAID_BILL, REGISTER, refusal, SHIFT } from '../__fixtures__/pos';

/** Answers the key, with its vars when there are any, so a test can see which message was picked. */
const t = (key: string, options?: { vars: Record<string, string | number> }) =>
  options ? `${key} ${JSON.stringify(options.vars)}` : key;

const issues = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) => (result.error?.issues ?? []).map((issue) => `${issue.path.join('.')}: ${issue.message}`);

describe('money', () => {
  it('shows whole rupees without paise and paise when there are any', () => {
    expect(money(56_000)).toBe('₹560');
    expect(money(150_000)).toBe('₹1,500');
    expect(money(10_550)).toBe('₹105.50');
    expect(money(100, '$')).toBe('$1');
  });

  it('reads typed whole rupees as paise and refuses anything else', () => {
    expect(toPaise(' 12 ')).toBe(1_200);
    expect(rupeesToPaise('12')).toBe(1_200);
    expect(rupeesToPaise(' 0 ')).toBe(0);
    expect(rupeesToPaise('12.5')).toBeNull();
    expect(rupeesToPaise('-5')).toBeNull();
    expect(rupeesToPaise('')).toBeNull();
    expect(rupeesToPaise('10000000')).toBe(1_000_000_000);
    expect(rupeesToPaise('10000001')).toBeNull();
  });

  it('starts a field at the rupees rounded up, never short', () => {
    expect(paiseToRupeesText(10_000)).toBe('100');
    expect(paiseToRupeesText(10_050)).toBe('101');
  });
});

describe('server refusals', () => {
  it('tells a switched-off feature, an approval ask and a refused PIN apart', () => {
    expect(isPosOff(refusal('FEATURE_DISABLED'))).toBe(true);
    expect(isPosOff(refusal('POS_CONFLICT'))).toBe(false);
    expect(needsApproval(refusal('POS_APPROVAL_REQUIRED'))).toBe(true);
    expect(needsApproval(new Error('offline'))).toBe(false);
    expect(isPinRefused(refusal('POS_PIN_INVALID'))).toBe(true);
    expect(isPinRefused(refusal('POS_PIN_LOCKED'))).toBe(true);
    expect(isPinRefused(refusal('POS_APPROVAL_REQUIRED'))).toBe(false);
    expect(isPinRefused(new ApiError('no code'))).toBe(false);
  });
});

describe('PIN rules', () => {
  const rule = 'venueSmartPos.pin.rule {"min":4,"max":6}';

  it('takes 4 to 6 digits, trimmed', () => {
    expect(pinSchema(t).safeParse('1234').success).toBe(true);
    expect(pinSchema(t).safeParse(' 123456 ').data).toBe('123456');
  });

  it('refuses a PIN too short, too long or with letters, in one plain rule', () => {
    for (const pin of ['123', '1234567', '12a4']) {
      expect(issues(pinSchema(t).safeParse(pin))).toContain(`: ${rule}`);
    }
  });

  it('needs the person approving as well as their PIN', () => {
    expect(issues(approvalSchema(t).safeParse({ staff_id: '', pin: '1234' }))).toEqual([
      'staff_id: venueSmartPos.approval.pickPerson',
    ]);
    expect(approvalSchema(t).safeParse({ staff_id: 'st1', pin: '1234' }).success).toBe(true);
  });

  it('wants the same PIN typed twice', () => {
    expect(issues(pinFormSchema(t).safeParse({ pin: '1234', again: '1243' }))).toEqual([
      'again: venueSmartPos.pin.mismatch',
    ]);
    expect(pinFormSchema(t).safeParse({ pin: '1234', again: '1234' }).success).toBe(true);
  });
});

describe('amount and reason fields', () => {
  it('lets an optional amount stay empty but not hold a part rupee', () => {
    expect(optionalRupees(t).safeParse('').success).toBe(true);
    expect(optionalRupees(t).safeParse(' 500 ').success).toBe(true);
    expect(issues(optionalRupees(t).safeParse('5.5'))).toEqual([
      ': venueSmartPos.common.amountRule',
    ]);
  });

  it('asks for a required amount and says when it is not whole rupees', () => {
    expect(issues(requiredRupees(t).safeParse(''))).toEqual([
      ': venueSmartPos.common.amountRequired',
    ]);
    expect(issues(requiredRupees(t).safeParse('5x'))).toEqual([
      ': venueSmartPos.common.amountRule',
    ]);
    expect(requiredRupees(t).safeParse('5').success).toBe(true);
  });

  it('needs a reason of at most 200 characters', () => {
    expect(issues(reasonText(t).safeParse('  '))).toEqual([
      ': venueSmartPos.common.reasonRequired',
    ]);
    expect(issues(reasonText(t).safeParse('x'.repeat(201)))).toEqual([
      ': venueSmartPos.common.tooLong {"max":200}',
    ]);
    expect(reasonText(t).safeParse('x'.repeat(200)).success).toBe(true);
  });
});

describe('cash', () => {
  it('suggests the exact amount, then the next notes up, each once', () => {
    expect(cashSuggestions(35_700)).toEqual([35_700, 40_000, 50_000, 200_000]);
    expect(cashSuggestions(50_000)).toEqual([50_000, 200_000]);
    expect(cashSuggestions(0)).toEqual([0]);
  });

  it('works out the change, and none while the cash is short or not whole', () => {
    expect(changeFor(35_700, '400')).toBe(4_300);
    expect(changeFor(35_700, '357')).toBe(0);
    expect(changeFor(35_700, '300')).toBeNull();
    expect(changeFor(35_700, 'abc')).toBeNull();
  });
});

describe('shift money', () => {
  it('uses the takings, or zero before any sale', () => {
    expect(shiftTotals(SHIFT).cash_paise).toBe(50_000);
    expect(shiftTotals({ ...SHIFT, totals: null })).toEqual({
      upi_paise: 0,
      cash_paise: 0,
      card_paise: 0,
      total_paise: 0,
      cash_refunds_paise: 0,
    });
  });

  it('takes the server figure for the drawer, else opening plus cash sales less cash refunds', () => {
    expect(expectedCash({ ...SHIFT, expected_cash_paise: 99_900 })).toBe(99_900);
    const totals = {
      upi_paise: 0,
      cash_paise: 50_000,
      card_paise: 0,
      total_paise: 50_000,
      cash_refunds_paise: 10_000,
    };
    expect(expectedCash({ ...SHIFT, expected_cash_paise: null, totals })).toBe(140_000);
    expect(expectedCash({ ...SHIFT, expected_cash_paise: null, totals: null })).toBe(100_000);
  });

  it('compares the counted cash with what is expected', () => {
    expect(countedDifference(150_000, '1450')).toBe(-5_000);
    expect(countedDifference(150_000, '1500')).toBe(0);
    expect(countedDifference(150_000, 'abc')).toBeNull();
    expect(differenceKey(0)).toBe('venueSmartPos.close.matches');
    expect(differenceKey(-1)).toBe('venueSmartPos.close.short');
    expect(differenceKey(1)).toBe('venueSmartPos.close.extra');
    expect(closedDifference({ difference_paise: null })).toBe(0);
    expect(closedDifference({ difference_paise: -200 })).toBe(-200);
  });
});

describe('refunds', () => {
  it('lets back only what was paid, less what is refunded or already asked for', () => {
    expect(refundable(PAID_BILL)).toBe(35_700);
    expect(
      refundable({ ...PAID_BILL, refunded_paise: 5_000, refund_requested_paise: 10_000 }),
    ).toBe(20_700);
    expect(refundable({ ...PAID_BILL, refunded_paise: 40_000 })).toBe(0);
  });

  it('offers back to UPI only when a UPI payment came in', () => {
    expect(refundMethods(PAID_BILL)).toEqual([
      VenuePosRefundMethod.OriginalUpi,
      VenuePosRefundMethod.CashDrawer,
    ]);
    const pendingUpi = [{ ...CONFIRMED_UPI, status: VenuePosPaymentStatus.Pending }];
    expect(refundMethods({ ...PAID_BILL, payments: pendingUpi })).toEqual([
      VenuePosRefundMethod.CashDrawer,
    ]);
    const cash = PAID_BILL.payments.filter(
      (payment) => payment.method === VenuePosPaymentMethod.Cash,
    );
    expect(refundMethods({ ...PAID_BILL, payments: cash })).toEqual([
      VenuePosRefundMethod.CashDrawer,
    ]);
  });

  it('refuses more than can go back', () => {
    const schema = refundSchema(t, 35_700);
    const base = { reason: 'Cold', method: VenuePosRefundMethod.CashDrawer };
    expect(issues(schema.safeParse({ ...base, amount: '400' }))).toEqual([
      'amount: venueSmartPos.refund.tooMuch {"amount":"₹357"}',
    ]);
    expect(issues(schema.safeParse({ ...base, amount: '' }))).toEqual([
      'amount: venueSmartPos.common.amountRequired',
    ]);
    expect(issues(schema.safeParse({ ...base, amount: '5x' }))).toEqual([
      'amount: venueSmartPos.common.amountRule',
    ]);
    expect(schema.safeParse({ ...base, amount: '357' }).success).toBe(true);
  });
});

describe('discount', () => {
  const base = { reason: 'Regular', code: '' };

  it('takes whole rupees or a whole percent from 1 to 100', () => {
    const schema = discountSchema(t);
    expect(
      schema.safeParse({ ...base, kind: VenuePosDiscountKind.Amount, value: '500' }).success,
    ).toBe(true);
    expect(
      schema.safeParse({ ...base, kind: VenuePosDiscountKind.Percent, value: '100' }).success,
    ).toBe(true);
    for (const value of ['0', '101']) {
      expect(
        issues(schema.safeParse({ ...base, kind: VenuePosDiscountKind.Percent, value })),
      ).toEqual(['value: venueSmartPos.discount.percentRule']);
    }
  });

  it('asks for rupees typed as whole numbers, with the reason checked alongside', () => {
    const schema = discountSchema(t);
    expect(
      issues(schema.safeParse({ ...base, kind: VenuePosDiscountKind.Amount, value: ' ' })),
    ).toEqual(['value: venueSmartPos.common.amountRequired']);
    expect(
      issues(
        schema.safeParse({
          ...base,
          reason: '',
          kind: VenuePosDiscountKind.Percent,
          value: '12.5',
        }),
      ),
    ).toEqual([
      'reason: venueSmartPos.common.reasonRequired',
      'value: venueSmartPos.common.amountRule',
    ]);
  });

  it('takes a coupon code in the shape the venue stores it, whatever the value field holds', () => {
    const schema = discountSchema(t);
    const coupon = { ...base, kind: VenuePosDiscountKind.Coupon, value: '' };
    expect(schema.safeParse({ ...coupon, code: ' monsoon-10 ' }).success).toBe(true);
    expect(issues(schema.safeParse({ ...coupon, code: '  ' }))).toEqual([
      'code: venueSmartPos.discount.codeRequired',
    ]);
    for (const code of ['AB', '-OFF', 'TEN OFF', 'X'.repeat(31)]) {
      expect(issues(schema.safeParse({ ...coupon, code }))).toEqual([
        'code: venueSmartPos.discount.codeRule',
      ]);
    }
    expect(couponCode(' monsoon_10 ')).toBe('MONSOON_10');
  });

  it('sends paise for an amount and the percent itself for a percent', () => {
    expect(discountValue({ kind: VenuePosDiscountKind.Amount, value: '50' })).toBe(5_000);
    expect(discountValue({ kind: VenuePosDiscountKind.Amount, value: 'x' })).toBeNull();
    expect(discountValue({ kind: VenuePosDiscountKind.Percent, value: '10' })).toBe(10);
    expect(discountValue({ kind: VenuePosDiscountKind.Percent, value: '0' })).toBeNull();
    expect(discountValue({ kind: VenuePosDiscountKind.Coupon, value: '10' })).toBeNull();
  });

  it('previews the new total with tax on what is left', () => {
    expect(discountPreview(BILL, { kind: VenuePosDiscountKind.Amount, value: '40' })).toBe(31_500);
    expect(discountPreview(BILL, { kind: VenuePosDiscountKind.Percent, value: '10' })).toBe(32_130);
    const inclusive = { ...BILL, tax_mode: FoodTaxMode.Inclusive };
    expect(discountPreview(inclusive, { kind: VenuePosDiscountKind.Amount, value: '40' })).toBe(
      30_000,
    );
    expect(discountPreview(BILL, { kind: VenuePosDiscountKind.Amount, value: '' })).toBeNull();
    // Only the server knows a coupon's percent.
    expect(discountPreview(BILL, { kind: VenuePosDiscountKind.Coupon, value: '10' })).toBeNull();
  });
});

describe('bill words', () => {
  it('names a bill by number and table, and its type and status', () => {
    expect(billTitle(t, BILL)).toBe(
      'venueSmartPos.bill.titleWithTable {"no":"#033","table":"Table 2"}',
    );
    expect(billTitle(t, { order_no: '#034', table_label: null })).toBe('#034');
    expect(typeLabel(t, VenuePosOrderType.Takeaway)).toBe('venueSmartPos.type.TAKEAWAY');
    expect(statusLabel(t, VenuePosOrderStatus.Held)).toBe('venueSmartPos.status.HELD');
  });

  it('puts a line choices on one line, skipping blanks', () => {
    expect(lineDetail({ size: 'Large', modifiers: ['Oat'], note: 'No sugar' })).toBe(
      'Large · Oat · No sugar',
    );
    expect(lineDetail({ size: null, modifiers: [], note: '  ' })).toBe('');
  });
});

describe('POS settings forms', () => {
  it('needs a name for a person, within the limit, and a known role', () => {
    expect(issues(staffSchema(t).safeParse({ name: ' ', role: VenueStaffRole.Chef }))).toEqual([
      'name: venueSmartPos.staff.nameRequired',
    ]);
    expect(
      issues(staffSchema(t).safeParse({ name: 'x'.repeat(61), role: VenueStaffRole.Chef })),
    ).toEqual(['name: venueSmartPos.common.tooLong {"max":60}']);
    expect(staffSchema(t).safeParse({ name: 'Asha', role: 'OWNER' }).success).toBe(false);
  });

  const NO_DEVICES = {
    printer: false,
    printerType: VenuePrinterType.Bluetooth,
    printerWidth: '58' as const,
    printerName: '',
    printAfterPay: false,
    terminal: false,
    terminalLabel: '',
    terminalPaired: false,
    barcodeScanner: false,
  };

  it('needs a till name; its place, printer and card machine are optional', () => {
    const values = { name: '', location: '', active: true, managerApproval: true, ...NO_DEVICES };
    expect(issues(registerSchema(t).safeParse(values))).toEqual([
      'name: venueSmartPos.register.nameRequired',
    ]);
    expect(registerSchema(t).safeParse({ ...values, name: 'Bar' }).success).toBe(true);
  });

  it("keeps the printer and card machine names within the server's limits and the paper to 58 or 80 mm", () => {
    const values = {
      name: 'Bar',
      location: '',
      active: true,
      managerApproval: true,
      ...NO_DEVICES,
    };
    expect(
      issues(
        registerSchema(t).safeParse({
          ...values,
          printerName: 'p'.repeat(61),
          terminalLabel: 'c'.repeat(41),
        }),
      ),
    ).toEqual([
      'printerName: venueSmartPos.common.tooLong {"max":60}',
      'terminalLabel: venueSmartPos.common.tooLong {"max":40}',
    ]);
    expect(registerSchema(t).safeParse({ ...values, printerWidth: '72' }).success).toBe(false);
    expect(registerSchema(t).safeParse({ ...values, printerType: 'USB' }).success).toBe(false);
  });

  it('starts a new till in use with the manager PIN on and no devices, and an existing one as it is', () => {
    expect(registerDefaults(null)).toEqual({
      name: '',
      location: '',
      active: true,
      managerApproval: true,
      ...NO_DEVICES,
    });
    expect(registerDefaults({ ...REGISTER, active: false })).toEqual({
      name: 'Front counter',
      location: 'By the door',
      active: false,
      managerApproval: true,
      ...NO_DEVICES,
    });
  });

  it("starts from the till's own printer and card machine", () => {
    const settings = {
      ...REGISTER.settings,
      print_receipt_after_payment: true,
      receipt_printer: { type: VenuePrinterType.Network, width: 80, name: 'Epson' },
      card_terminal: { label: 'HDFC', paired: true },
    };
    expect(registerDefaults({ ...REGISTER, settings })).toMatchObject({
      printer: true,
      printerType: VenuePrinterType.Network,
      printerWidth: '80',
      printerName: 'Epson',
      printAfterPay: true,
      terminal: true,
      terminalLabel: 'HDFC',
      terminalPaired: true,
    });
    const narrow = { ...settings, receipt_printer: { ...settings.receipt_printer, width: 58 } };
    expect(registerDefaults({ ...REGISTER, settings: narrow }).printerWidth).toBe('58');
  });

  it('sends the till id only when changing one, with trimmed words, and clears devices switched off', () => {
    const values = {
      name: ' Bar ',
      location: ' Back ',
      active: false,
      managerApproval: false,
      ...NO_DEVICES,
      printAfterPay: true,
    };
    expect(toRegisterInput(null, values)).toEqual({
      name: 'Bar',
      location: 'Back',
      active: false,
      settings: {
        manager_approval: false,
        barcode_scanner: false,
        print_receipt_after_payment: false,
        receipt_printer: null,
        card_terminal: null,
      },
    });
    expect(toRegisterInput('reg1', values)).toMatchObject({ register_id: 'reg1', name: 'Bar' });
  });

  it('sends the printer and card machine that are switched on', () => {
    const values = {
      name: 'Bar',
      location: '',
      active: true,
      managerApproval: true,
      barcodeScanner: true,
      printer: true,
      printerType: VenuePrinterType.Network,
      printerWidth: '80' as const,
      printerName: ' Epson ',
      printAfterPay: true,
      terminal: true,
      terminalLabel: ' HDFC ',
      terminalPaired: true,
    };
    expect(toRegisterInput('reg1', values).settings).toEqual({
      manager_approval: true,
      barcode_scanner: true,
      print_receipt_after_payment: true,
      receipt_printer: { type: VenuePrinterType.Network, width: 80, name: 'Epson' },
      card_terminal: { label: 'HDFC', paired: true },
    });
  });
});
