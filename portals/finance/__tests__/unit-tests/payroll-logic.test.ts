/**
 * Finance › Payroll — the rules the screens act on, each mirroring the server
 * (server/src/modules/hr/payroll): which payout can be retried, who may
 * release, and which runs each tab shows. What a release pays is the server's
 * own `payable` count, never worked out here.
 */
import { describe, expect, it } from 'vitest';
import { lineActionOf } from '../../src/pages/finance/payroll-page/detail/line-action';
import { payrollAccessOf, releaseBlockOf } from '../../src/pages/finance/payroll-page/payroll-access';
import { RUN_SCOPE_FILTERS, runScopeItems } from '../../src/pages/finance/payroll-page/run-scopes';
import { heldStep, makePayout } from '../mocks/payroll.mock';

describe('lineActionOf — the one action a salary row offers', () => {
  it('retries a failed payout, and resends one that never reached Razorpay', () => {
    expect(lineActionOf({ payout: makePayout({ status: 'FAILED', failure_reason: 'Account closed' }) }, 'RELEASED')).toBe('RETRY');
    expect(lineActionOf({ payout: makePayout({ status: 'PROCESSING', razorpay_payout_id: null }) }, 'RELEASED')).toBe('RETRY');
  });

  it('asks Razorpay about a payout it already has, and offers nothing once paid or before sending', () => {
    expect(lineActionOf({ payout: makePayout({ razorpay_payout_id: 'pout_1' }) }, 'RELEASED')).toBe('REFRESH');
    expect(lineActionOf({ payout: makePayout({ status: 'PAID', utr: 'UTR1' }) }, 'COMPLETED')).toBe('NONE');
    expect(lineActionOf({ payout: null }, 'RELEASED')).toBe('NONE');
  });

  it('pays a held salary only in a released or completed run, and only before any payout', () => {
    const hold = heldStep('Bank proof pending');
    expect(lineActionOf({ hold, payout: null }, 'RELEASED')).toBe('PAY_HELD');
    expect(lineActionOf({ hold, payout: null }, 'COMPLETED')).toBe('PAY_HELD');
    expect(lineActionOf({ hold, payout: null }, 'APPROVED')).toBe('NONE');
    expect(lineActionOf({ hold, payout: makePayout() }, 'RELEASED')).toBe('NONE');
  });
});

describe('payroll access — who may release', () => {
  it('lets a Finance Manager or Super Admin act, and nobody else', () => {
    expect(payrollAccessOf(['FINANCE_MANAGER'], 'u1', 'u2').canWrite).toBe(true);
    expect(payrollAccessOf(['SUPER_ADMIN'], 'u1', 'u2').canWrite).toBe(true);
    expect(payrollAccessOf(['FINANCE_USER'], 'u1', 'u2').canWrite).toBe(false);
    expect(payrollAccessOf(null, null, 'u2')).toEqual({ canWrite: false, isApprover: false });
  });

  it('recognises the approver only by a matching account id', () => {
    expect(payrollAccessOf(['SUPER_ADMIN'], 'u2', 'u2').isApprover).toBe(true);
    expect(payrollAccessOf(['SUPER_ADMIN'], 'u1', 'u2').isApprover).toBe(false);
    // A run nobody approved (or an unknown account) never matches.
    expect(payrollAccessOf(['SUPER_ADMIN'], 'u1', null).isApprover).toBe(false);
    expect(payrollAccessOf(['SUPER_ADMIN'], undefined, undefined).isApprover).toBe(false);
  });

  it('names the most fundamental reason Release is unavailable', () => {
    expect(releaseBlockOf({ canWrite: false, isApprover: true }, false)).toBe('READ_ONLY');
    expect(releaseBlockOf({ canWrite: true, isApprover: true }, false)).toBe('APPROVER');
    expect(releaseBlockOf({ canWrite: true, isApprover: false }, false)).toBe('NOT_CONFIGURED');
    expect(releaseBlockOf({ canWrite: true, isApprover: false }, true)).toBeNull();
  });
});

describe('the runs list tabs', () => {
  it('opens on the runs waiting for release, and filters each tab by one status', () => {
    expect(runScopeItems((key) => key).map((item) => item.value)).toEqual(['waiting', 'released', 'paid', 'all']);
    expect(RUN_SCOPE_FILTERS.waiting).toEqual([{ field: 'status', op: 'eq', value: 'APPROVED' }]);
    expect(RUN_SCOPE_FILTERS.released).toEqual([{ field: 'status', op: 'eq', value: 'RELEASED' }]);
    expect(RUN_SCOPE_FILTERS.paid).toEqual([{ field: 'status', op: 'eq', value: 'COMPLETED' }]);
    expect(RUN_SCOPE_FILTERS.all).toEqual([]);
  });
});
