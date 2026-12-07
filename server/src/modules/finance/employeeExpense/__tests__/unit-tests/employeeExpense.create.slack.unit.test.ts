/**
 * employeeExpenseService.create → Finance Slack alert. What matters: a filed
 * claim is announced with the published (joined) claim — the employee's current
 * name, the claim id and amount Finance will review — and a claim refused by
 * validation is never written or announced.
 */
const announceExpenseClaim = jest.fn();
const create = jest.fn();
const aggregate = jest.fn();

jest.mock('@modules/finance/finance/finance.slack', () => ({
  announceExpenseClaim: (c: unknown) => announceExpenseClaim(c),
}));
jest.mock('../../employeeExpense.model', () => ({
  EMPLOYEE_EXPENSE_CATEGORIES: ['TRAVEL', 'OTHER'],
  EmployeeExpenseModel: { create: (a: unknown) => create(a), aggregate: (a: unknown) => aggregate(a) },
}));

import { employeeExpenseService } from '../../employeeExpense.service';

const EMPLOYEE = '64b7f0c2a1b2c3d4e5f6a7b8';

beforeEach(() => {
  jest.clearAllMocks();
  create.mockImplementation(async (fields: Record<string, unknown>) => ({ _id: 'exp1', ...fields }));
  aggregate.mockImplementation(async () => [
    {
      _id: 'exp1',
      claim_id: 'DUN-EXP-ABC123',
      employee_id: EMPLOYEE,
      employee_name: 'Neha',
      category: 'TRAVEL',
      amount: 450,
      description: 'Cab to venue',
      payment_method: 'UPI',
      status: 'PENDING',
    },
  ]);
});

describe('employeeExpenseService.create Slack alert', () => {
  it('announces the published claim once it is filed', async () => {
    const claim = await employeeExpenseService.create(EMPLOYEE, { amount: 450, date: '2026-12-01', category: 'TRAVEL', description: 'Cab to venue' });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ status: 'PENDING', amount: 450, category: 'TRAVEL' }));
    expect(announceExpenseClaim).toHaveBeenCalledWith(claim);
    expect(claim).toEqual(expect.objectContaining({ id: 'exp1', claim_id: 'DUN-EXP-ABC123', employee_name: 'Neha', amount: 450, category: 'TRAVEL' }));
  });

  it('announces nothing for a claim refused by validation', async () => {
    await expect(employeeExpenseService.create(EMPLOYEE, { amount: 0, date: '2026-12-01' })).rejects.toThrow('greater than 0');
    expect(create).not.toHaveBeenCalled();
    expect(announceExpenseClaim).not.toHaveBeenCalled();
  });
});
