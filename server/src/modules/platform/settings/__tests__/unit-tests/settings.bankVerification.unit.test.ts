import { BANK_VERIFICATION_DAILY_ATTEMPTS_RANGE, cleanBankVerificationDailyAttempts } from '../../settings.service';

describe('cleanBankVerificationDailyAttempts — the daily ₹1-check cap', () => {
  it('defaults to 3 when unset or not a number — never to the minimum', () => {
    for (const unset of [null, undefined, '', 'abc', Number.NaN]) {
      expect(cleanBankVerificationDailyAttempts(unset)).toBe(3);
    }
  });

  it('keeps a whole number in range and floors a fraction', () => {
    expect(cleanBankVerificationDailyAttempts(5)).toBe(5);
    expect(cleanBankVerificationDailyAttempts('7')).toBe(7);
    expect(cleanBankVerificationDailyAttempts(4.9)).toBe(4);
  });

  it('holds an out-of-range number to the nearest end (1-10)', () => {
    expect(BANK_VERIFICATION_DAILY_ATTEMPTS_RANGE).toEqual({ min: 1, max: 10 });
    expect(cleanBankVerificationDailyAttempts(0)).toBe(1);
    expect(cleanBankVerificationDailyAttempts(-4)).toBe(1);
    expect(cleanBankVerificationDailyAttempts(99)).toBe(10);
  });
});
