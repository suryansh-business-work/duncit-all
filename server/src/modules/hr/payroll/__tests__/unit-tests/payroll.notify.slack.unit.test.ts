/**
 * Payroll notices → Finance Slack alerts. What matters: an approved run and a
 * failed salary payout are each announced to Finance with the exact run / line
 * (and failure reason) the in-app notice is about, alongside that notice.
 */
const announcePayrollApproved = jest.fn();
const announcePayrollPayoutFailed = jest.fn();
const notifyHr = jest.fn();

jest.mock('@modules/finance/finance/finance.slack', () => ({
  announcePayrollApproved: (r: unknown) => announcePayrollApproved(r),
  announcePayrollPayoutFailed: (l: unknown, reason: string) => announcePayrollPayoutFailed(l, reason),
}));
jest.mock('@modules/hr/hr.notify', () => ({
  hrLink: (portal: string, path: string) => `https://${portal}.example${path}`,
  notifyHr: (...a: unknown[]) => notifyHr(...a),
  roleHolderIds: async () => ['u1'],
}));
jest.mock('@modules/hr/leave/leave.notify', () => ({ dayLabel: () => '1 Dec' }));
jest.mock('../../payroll.model', () => ({ HrPayrollLineModel: {} }));
jest.mock('../../payroll.history', () => ({ PAYROLL_RELEASE_ROLES: ['FINANCE_MANAGER', 'SUPER_ADMIN'] }));

import type { IPayrollLine, IPayrollRun } from '../../payroll.model';
import { notifyPayoutFailed, notifyRunApproved } from '../../payroll.notify';

beforeEach(() => {
  jest.clearAllMocks();
  notifyHr.mockResolvedValue(undefined);
});

it('announces the approved run and still sends the release notice', async () => {
  const run = { _id: 'run1', month: '2026-11', totals: { employees: 4, net_paise: 400000 }, approved: { by: { name: 'HR Lead' } } } as unknown as IPayrollRun;
  await notifyRunApproved(run);
  expect(announcePayrollApproved).toHaveBeenCalledWith(run);
  expect(notifyHr).toHaveBeenCalledWith(expect.objectContaining({ link: 'https://finance.example/payroll/run1' }), 'payroll.notify');
});

it('announces the failed payout line with its reason and still notifies HR and Finance', async () => {
  const line = { _id: 'l1', run_id: 'run1', month: '2026-11', employee: { name: 'Ravi' }, net_paise: 100 } as unknown as IPayrollLine;
  await notifyPayoutFailed(line, 'Account closed');
  expect(announcePayrollPayoutFailed).toHaveBeenCalledWith(line, 'Account closed');
  expect(notifyHr).toHaveBeenCalledWith(expect.objectContaining({ title: 'Salary payout failed for Ravi' }), 'payroll.notify');
});
