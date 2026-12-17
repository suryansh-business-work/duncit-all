import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { POS_MAX_PAISE } from '@duncit/venue-food/pos';
import { useVenueSmartCopy } from '../../src/pos/shared/copy';
import { isFeatureDisabled, needsApproval, posErrorCode, posErrorMessage } from '../../src/pos/shared/errors';
import { paiseOf, rupeesRule } from '../../src/pos/shared/moneyRules';
import { paiseToRupeesText, rupeesToPaise, showPaise } from '../../src/pos/shared/money';
import { useOpIds } from '../../src/pos/shared/opIds';
import { PIN_MAX, PIN_MIN, REASON_MAX, pinRule, reasonRule } from '../../src/pos/shared/pin';
import { gqlError } from './posFixtures';

const { result: copy } = renderHook(() => useVenueSmartCopy());
const t = copy.current.t;
const messages = (parsed: { success: boolean; error?: { issues: { message: string }[] } }) => parsed.error?.issues.map((issue) => issue.message) ?? [];

afterEach(() => vi.restoreAllMocks());

describe('rupeesToPaise', () => {
  it.each([
    ['250', 25000],
    ['250.5', 25050],
    ['250.50', 25050],
    [' 12.05 ', 1205],
    ['0', 0],
    ['0.01', 1],
  ])('reads %s as %i paise without a float', (raw, paise) => {
    expect(rupeesToPaise(raw)).toBe(paise);
  });

  it.each(['', 'abc', '-5', '1.234', '1.2.3', '1.', '.5', '1e3', '12,50'])('refuses %j', (raw) => {
    expect(rupeesToPaise(raw)).toBeNull();
  });

  it('refuses more than the counter may ever ring', () => {
    expect(rupeesToPaise(String(POS_MAX_PAISE / 100))).toBe(POS_MAX_PAISE);
    expect(rupeesToPaise(String(POS_MAX_PAISE / 100 + 1))).toBeNull();
    expect(rupeesToPaise('9'.repeat(30))).toBeNull();
  });

  it('shows paise as money and back as the text a rupee box starts with', () => {
    expect(showPaise(25000, '₹')).toContain('250');
    expect(showPaise(25050, '₹')).toContain('250.5');
    expect(paiseToRupeesText(25050)).toBe('250.5');
    expect(paiseToRupeesText(25000)).toBe('250');
  });
});

describe('rupeesRule', () => {
  it('accepts a real amount and reads it back in paise', () => {
    expect(rupeesRule(t).safeParse('99.99').success).toBe(true);
    expect(paiseOf('99.99')).toBe(9999);
    expect(paiseOf('nope')).toBe(0);
  });

  it('says why an amount is refused: not money, zero, or above the most', () => {
    expect(messages(rupeesRule(t).safeParse('ten'))).toEqual(['Enter an amount like 250 or 250.50']);
    expect(messages(rupeesRule(t).safeParse('0'))).toEqual(['Enter more than ₹0']);
    expect(messages(rupeesRule(t, { maxPaise: 5000, symbol: '₹' }).safeParse('50.01'))[0]).toContain('50');
    expect(rupeesRule(t, { maxPaise: 5000 }).safeParse('50').success).toBe(true);
  });

  it('lets a drawer count be zero and an optional box stay empty', () => {
    expect(rupeesRule(t, { allowZero: true }).safeParse('0').success).toBe(true);
    expect(rupeesRule(t, { optional: true }).safeParse('  ').success).toBe(true);
    expect(rupeesRule(t).safeParse('').success).toBe(false);
  });
});

describe('pinRule and reasonRule', () => {
  it('takes a PIN of digits only, between the server bounds', () => {
    expect(PIN_MIN).toBe(4);
    expect(PIN_MAX).toBe(6);
    expect(pinRule(t).safeParse('1234').success).toBe(true);
    expect(pinRule(t).safeParse('123456').success).toBe(true);
    expect(messages(pinRule(t).safeParse(''))[0]).toBe('Type the PIN');
    expect(messages(pinRule(t).safeParse('12a4'))).toContain('Use numbers only');
    expect(messages(pinRule(t).safeParse('123'))).toContain('Use 4 to 6 numbers');
    expect(messages(pinRule(t).safeParse('1234567'))).toContain('Use 4 to 6 numbers');
  });

  it('wants a reason, trimmed, and not longer than the server keeps', () => {
    expect(reasonRule(t).safeParse('  wrong dish ').data).toBe('wrong dish');
    expect(messages(reasonRule(t).safeParse('   '))[0]).toBe(t('venueSmartWebPos.common.reasonRequired'));
    expect(reasonRule(t).safeParse('x'.repeat(REASON_MAX)).success).toBe(true);
    expect(messages(reasonRule(t).safeParse('x'.repeat(REASON_MAX + 1)))[0]).toContain(String(REASON_MAX));
  });
});

describe('POS errors', () => {
  it('reads the server code, or nothing for a network failure', () => {
    expect(posErrorCode(gqlError('POS_CONFLICT'))).toBe('POS_CONFLICT');
    expect(posErrorCode(new Error('offline'))).toBe('');
    expect(posErrorCode({ errors: [{ message: 'x', extensions: { code: 42 } }] })).toBe('');
  });

  it('knows a switched-off feature and an approval request', () => {
    expect(isFeatureDisabled(gqlError('FEATURE_DISABLED'))).toBe(true);
    expect(isFeatureDisabled(gqlError('POS_CONFLICT'))).toBe(false);
    expect(needsApproval(gqlError('POS_APPROVAL_REQUIRED'))).toBe(true);
    expect(needsApproval(new Error('x'))).toBe(false);
  });

  it('says a known code in its own sentence and anything else in the server words or a plain fallback', () => {
    expect(posErrorMessage(t, gqlError('POS_PIN_INVALID'))).toBe(t('venueSmartWebPos.errors.POS_PIN_INVALID'));
    expect(posErrorMessage(t, gqlError('BAD_USER_INPUT', 'Choose a dish'))).toBe('Choose a dish');
    expect(posErrorMessage(t, null)).toBe(t('venueSmartWebPos.errors.generic'));
  });
});

describe('useOpIds', () => {
  it('hands back the same id for a retried action and a new one once it succeeded', () => {
    const { result } = renderHook(() => useOpIds());
    const first = result.current.idFor('cash:o1');
    expect(result.current.idFor('cash:o1')).toBe(first);
    expect(result.current.idFor('card:o1')).not.toBe(first);
    result.current.done('cash:o1');
    expect(result.current.idFor('cash:o1')).not.toBe(first);
  });
});
