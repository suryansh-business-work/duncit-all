import { formatCurrency, type HrPayoutMode, HR_PAYROLL_CURRENCY } from '@duncit/utils';
import type { HrPayrollSource } from '@duncit/gql-types';

/**
 * The payroll API speaks rupees (server/src/modules/hr/payroll/payroll.schema.ts):
 * run totals carry no currency of their own, and a salary in any other
 * currency is refused as UNSUPPORTED_CURRENCY. Lines still name theirs.
 */
export const PAYROLL_CURRENCY = HR_PAYROLL_CURRENCY;

/** A payroll amount to the paisa. */
export const payrollMoney = (value: number, currency: string = PAYROLL_CURRENCY) => formatCurrency(value, currency, 2);

// Every key below is written out so the translation gate sees each one as a literal.
export const PAYROLL_SOURCE_KEYS: Readonly<Record<HrPayrollSource, string>> = {
  SCHEDULER: 'hrOps.payroll.source.SCHEDULER',
  MANUAL: 'hrOps.payroll.source.MANUAL',
};

export const PAYOUT_MODE_KEYS: Readonly<Record<HrPayoutMode, string>> = {
  IMPS: 'hrOps.payroll.settings.mode.IMPS',
  NEFT: 'hrOps.payroll.settings.mode.NEFT',
};
