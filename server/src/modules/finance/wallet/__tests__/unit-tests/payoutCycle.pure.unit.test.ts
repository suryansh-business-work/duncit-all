import { defaultPayoutMode, parseCycleReason, parsePayoutMode, payoutChoiceOf } from '../../payoutCycle.service';
import { payoutAccountPub, transferMethod } from '../../withdrawal.account';
import { maskedBank } from '../../userPayoutCycles.service';

/** The rules behind a person's payout cycle and the accounts a withdrawal may pay. */

describe('defaultPayoutMode', () => {
  const settings = { host_payout_mode: 'WEEKLY', venue_payout_mode: 'MONTH_END' };

  it('gives venue owners the venue cycle and everyone else the host one', () => {
    expect(defaultPayoutMode(settings, 'VENUE_OWNER')).toBe('MONTH_END');
    expect(defaultPayoutMode(settings, 'HOST')).toBe('WEEKLY');
    expect(defaultPayoutMode(settings, 'CLUB_ADMIN')).toBe('WEEKLY');
  });

  it('reads an unknown stored cycle as Instant', () => {
    expect(defaultPayoutMode({ host_payout_mode: 'DAILY', venue_payout_mode: '' }, 'HOST')).toBe('IMMEDIATE');
  });
});

describe('payoutChoiceOf / parsePayoutMode / parseCycleReason', () => {
  it('reads only a real cycle as a choice', () => {
    expect(payoutChoiceOf({ finance: { payout_mode: 'WEEKLY' } })).toBe('WEEKLY');
    expect(payoutChoiceOf({ finance: { payout_mode: 'SOMETIMES' } })).toBeNull();
    expect(payoutChoiceOf({ finance: null })).toBeNull();
    expect(payoutChoiceOf(null)).toBeNull();
  });

  it('accepts the three cycles and null, and names the field otherwise', () => {
    expect(parsePayoutMode('IMMEDIATE')).toBe('IMMEDIATE');
    expect(parsePayoutMode(null)).toBeNull();
    expect(parsePayoutMode(undefined)).toBeNull();
    expect(() => parsePayoutMode('weekly')).toThrow(expect.objectContaining({ extensions: { code: 'BAD_USER_INPUT', field: 'mode' } }));
  });

  it('wants a trimmed reason of at most 300 characters', () => {
    expect(parseCycleReason('  Asked by phone ')).toBe('Asked by phone');
    expect(parseCycleReason('x'.repeat(300))).toHaveLength(300);
    expect(() => parseCycleReason(undefined)).toThrow(/why/);
    expect(() => parseCycleReason('x'.repeat(301))).toThrow(/under 300/);
  });
});

describe('transferMethod', () => {
  it('pays UPI by UPI whatever was asked, and a bank account by the IMPS or NEFT asked for', () => {
    expect(transferMethod({ payout_method: 'UPI' }, 'NEFT')).toBe('UPI');
    expect(transferMethod({ payout_method: 'IMPS' }, 'NEFT')).toBe('NEFT');
    expect(transferMethod({ payout_method: 'NEFT' }, 'IMPS')).toBe('IMPS');
    expect(transferMethod({ payout_method: 'NEFT' }, 'UPI')).toBe('NEFT');
    expect(transferMethod({ payout_method: 'IMPS' }, null)).toBe('IMPS');
  });
});

describe('masked destinations', () => {
  it('masks a verified UPI account for its owner', () => {
    expect(
      payoutAccountPub({
        id: 'HOST:1',
        source: 'HOST',
        label: 'Asha',
        payout_method: 'UPI',
        account_holder_name: 'Asha',
        account_number: '',
        ifsc_code: '',
        upi_id: 'asha@okhdfcbank',
      }).destination_masked
    ).toBe('as***@okhdfcbank');
  });

  it("shows Finance where a person's own check points, and nothing when it names no destination", () => {
    expect(maskedBank({ payout_method: 'NEFT', account_number: '987654321', ifsc_code: 'SBIN0000001' })).toBe('XXXXX4321 · SBIN0000001');
    expect(maskedBank({ payout_method: 'UPI', upi_id: 'me@ybl' })).toBe('me***@ybl');
    expect(maskedBank({ payout_method: 'IMPS', account_number: '987654321' })).toBe('XXXXX4321 · ');
    expect(maskedBank({ payout_method: 'IMPS' })).toBe('');
    expect(maskedBank({})).toBe('');
    expect(maskedBank(null)).toBe('');
  });
});
