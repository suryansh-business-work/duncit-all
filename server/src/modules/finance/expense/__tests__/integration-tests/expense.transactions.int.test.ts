import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { ExpenseModel } from '../../expense.model';
import { expenseService } from '../../expense.service';

/** Two people changing one expense at the same moment, on a database with transactions as production has. */
useReplicaSet();

const EXPENSE = { date: '2026-06-10', category: 'RENT', amount: 1000, description: 'Office rent', payment_method: 'BANK_TRANSFER' };
const seed = () => expenseService.create(EXPENSE, new Types.ObjectId().toString());
const refund = (id: string, amount: number) => expenseService.addRefund(id, { date: '2026-06-20', amount });
const now = async (id: string) => {
  const doc = await ExpenseModel.findById(id).lean().orFail();
  return { amount: doc.amount, refunds: doc.refunds.map((r) => r.amount) };
};

it('never refunds more than the expense when two refunds arrive together', async () => {
  const { id } = await seed();
  const results = await Promise.allSettled([refund(id, 700), refund(id, 600)]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { message: 'Refund cannot exceed the remaining expense amount' } });
  expect((await now(id)).refunds).toHaveLength(1);
});

it('records both refunds when both fit', async () => {
  const { id } = await seed();
  await Promise.all([refund(id, 300), refund(id, 400)]);
  expect((await now(id)).refunds.sort()).toEqual([300, 400]);
});

it('never leaves the amount below a refund that was recorded while it was being lowered', async () => {
  const { id } = await seed();
  const results = await Promise.allSettled([refund(id, 700), expenseService.update(id, { ...EXPENSE, amount: 500 })]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  const { amount, refunds } = await now(id);
  expect(refunds.reduce((sum, r) => sum + r, 0)).toBeLessThanOrEqual(amount);
});

it('keeps a refund that was added while another one was being removed', async () => {
  const { id } = await seed();
  const first = await refund(id, 100);
  await Promise.all([expenseService.removeRefund(id, first.refunds[0].refund_id), refund(id, 250)]);
  expect((await now(id)).refunds).toEqual([250]);
});

it('refuses a refund of nothing, and one without a real date', async () => {
  const { id } = await seed();
  await expect(refund(id, 0)).rejects.toThrow('Refund amount must be greater than 0');
  await expect(expenseService.addRefund(id, { date: 'someday', amount: 10 })).rejects.toThrow('Enter a valid refund date');
  expect((await now(id)).refunds).toEqual([]);
});

it('says so when the expense is gone', async () => {
  const gone = new Types.ObjectId().toString();
  const changes = [() => refund(gone, 10), () => expenseService.removeRefund(gone, 'ref_1'), () => expenseService.update(gone, EXPENSE)];
  for (const change of changes) {
    await expect(change()).rejects.toMatchObject({ message: 'Expense not found', extensions: { code: 'NOT_FOUND' } });
  }
});

it('remembers who changed the expense, and keeps that when nobody is named', async () => {
  const { id } = await expenseService.create(EXPENSE);
  const editor = '64b000000000000000000abc';
  await expenseService.update(id, { ...EXPENSE, amount: 900 }, editor);
  await expenseService.update(id, { ...EXPENSE, amount: 950 });
  const doc = await ExpenseModel.findById(id);
  expect([doc?.amount, String(doc?.updated_by)]).toEqual([950, editor]);
});
