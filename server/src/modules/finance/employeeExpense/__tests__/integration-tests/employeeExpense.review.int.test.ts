import { Types } from 'mongoose';
import { makeContext } from '@test/harness';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { employeeExpenseResolvers } from '../../employeeExpense.resolver';
import { EmployeeExpenseModel } from '../../employeeExpense.model';

/**
 * Deciding an employee expense claim, through the resolvers against a real
 * database. SUPER_ADMIN may both file a claim and decide claims, so the one
 * rule that matters here is that nobody decides their own.
 */

const { Mutation } = employeeExpenseResolvers;

async function makeStaff(roles: string[]) {
  const user = await UserModel.create({
    auth: { email: `expense-${new Types.ObjectId().toHexString()}@duncit.com` },
    profile: { first_name: 'Asha', last_name: 'Rao' },
    metadata: { role_keys: roles },
  });
  return makeContext({ id: String(user._id), roles });
}

const CLAIM = { date: '2026-10-01', amount: 1250.5, category: 'TRAVEL', merchant: 'Metro cab' };

describe('changing a claim Finance is deciding', () => {
  const CLOSED = { message: 'This claim has already been reviewed and can no longer be changed', extensions: { code: 'BAD_USER_INPUT' } };

  /** An employee's claim, and a way to have Finance approve it after the employee's request has read it as pending. */
  async function claimAndLateApproval() {
    const employee = await makeStaff(['USER', 'EMPLOYEE']);
    const finance = await makeStaff(['USER', 'FINANCE_MANAGER']);
    const claim = await Mutation.createEmployeeExpense(null, { input: CLAIM }, employee);
    const approveNow = () => Mutation.reviewEmployeeExpense(null, { expense_doc_id: claim.id, decision: 'APPROVED' }, finance);
    const read = EmployeeExpenseModel.findOne.bind(EmployeeExpenseModel);
    const approveAfterRead = () =>
      jest.spyOn(EmployeeExpenseModel, 'findOne').mockImplementationOnce((async (filter: never) => {
        const doc = await read(filter);
        await approveNow();
        return doc;
      }) as never);
    return { employee, id: claim.id, approveNow, approveAfterRead };
  }
  afterEach(() => jest.restoreAllMocks());

  it('saves an edit and removes a claim while it is pending', async () => {
    const { employee, id } = await claimAndLateApproval();
    const edited = await Mutation.updateEmployeeExpense(null, { expense_doc_id: id, input: { ...CLAIM, amount: 900 } }, employee);
    expect(edited).toMatchObject({ amount: 900, status: 'PENDING', merchant: 'Metro cab' });
    await expect(Mutation.deleteEmployeeExpense(null, { expense_doc_id: id }, employee)).resolves.toBe(true);
    expect(await EmployeeExpenseModel.findById(id)).toBeNull();
  });

  it('never changes the amount of a claim that was approved a moment earlier', async () => {
    const { employee, id, approveAfterRead } = await claimAndLateApproval();
    approveAfterRead();
    const edit = Mutation.updateEmployeeExpense(null, { expense_doc_id: id, input: { ...CLAIM, amount: 90000 } }, employee);
    await expect(edit).rejects.toMatchObject(CLOSED);
    expect(await EmployeeExpenseModel.findById(id).lean()).toMatchObject({ status: 'APPROVED', amount: 1250.5 });
  });

  it('never deletes a claim that was approved a moment earlier, and refuses both once it is decided', async () => {
    const { employee, id, approveAfterRead } = await claimAndLateApproval();
    approveAfterRead();
    await expect(Mutation.deleteEmployeeExpense(null, { expense_doc_id: id }, employee)).rejects.toMatchObject(CLOSED);
    await expect(Mutation.deleteEmployeeExpense(null, { expense_doc_id: id }, employee)).rejects.toMatchObject(CLOSED);
    await expect(Mutation.updateEmployeeExpense(null, { expense_doc_id: id, input: CLAIM }, employee)).rejects.toMatchObject(CLOSED);
    expect(await EmployeeExpenseModel.findById(id).lean()).toMatchObject({ status: 'APPROVED' });
  });
});

describe('reviewEmployeeExpense', () => {
  it('refuses a super admin approving or rejecting their own claim, and writes nothing', async () => {
    const admin = await makeStaff(['USER', 'SUPER_ADMIN']);
    const claim = await Mutation.createEmployeeExpense(null, { input: CLAIM }, admin);
    const warn = jest.spyOn(logs.server, 'warn').mockImplementation(() => undefined);

    for (const decision of ['APPROVED', 'REJECTED']) {
      await expect(
        Mutation.reviewEmployeeExpense(null, { expense_doc_id: claim.id, decision, note: 'Looks fine' }, admin)
      ).rejects.toMatchObject({
        message: 'You cannot decide your own claim. Another Finance approver has to review it',
        extensions: { code: 'FORBIDDEN' },
      });
    }

    const stored = await EmployeeExpenseModel.findById(claim.id).lean();
    expect(stored).toMatchObject({ status: 'PENDING', reviewed_by: null });
    expect(warn).toHaveBeenCalledWith(
      'employeeExpense',
      'review',
      expect.objectContaining({ msg: 'self-review refused', claimId: claim.claim_id, reviewerId: admin.user?.id })
    );
    warn.mockRestore();
  });

  it('lets a different Finance approver decide the same claim', async () => {
    const admin = await makeStaff(['USER', 'SUPER_ADMIN']);
    const finance = await makeStaff(['USER', 'FINANCE_MANAGER']);
    const claim = await Mutation.createEmployeeExpense(null, { input: CLAIM }, admin);

    const decided = await Mutation.reviewEmployeeExpense(
      null,
      { expense_doc_id: claim.id, decision: 'APPROVED', note: '' },
      finance
    );
    expect(decided).toMatchObject({ status: 'APPROVED', reviewed_by: finance.user?.id, amount: 1250.5 });
  });

  it('still answers a missing claim as not found rather than as a self-review', async () => {
    const finance = await makeStaff(['USER', 'FINANCE_MANAGER']);
    await expect(
      Mutation.reviewEmployeeExpense(
        null,
        { expense_doc_id: new Types.ObjectId().toHexString(), decision: 'APPROVED' },
        finance
      )
    ).rejects.toMatchObject({ message: 'This claim is not awaiting a decision' });
  });
});
