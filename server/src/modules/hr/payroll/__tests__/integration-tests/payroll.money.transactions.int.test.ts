/**
 * Salaries on a database that really has transactions, as production does: two
 * people approving at once, a step that stops half way, and a held salary paid
 * just as the run closes. A target is never paid by two payrolls, and no
 * salary is left where neither the scheduler nor a person can pay it.
 */
jest.mock('@services/email/email.service', () => {
  const actual = jest.requireActual('@services/email/email.service');
  return Object.fromEntries(
    Object.entries(actual).map(([key, value]) => [key, typeof value === 'function' ? jest.fn().mockResolvedValue(undefined) : value])
  );
});
jest.mock('@modules/hr/hr.notify', () => ({
  ...jest.requireActual('@modules/hr/hr.notify'),
  notifyHr: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@modules/finance/payout/razorpayX.gateway', () => ({
  ...jest.requireActual('@modules/finance/payout/razorpayX.gateway'),
  isPayoutConfigured: jest.fn().mockResolvedValue(true),
  createContact: jest.fn().mockResolvedValue('cont_test'),
  createFundAccount: jest.fn().mockResolvedValue('fa_test'),
  createPayout: jest.fn(),
  fetchPayout: jest.fn(),
  findPayoutsByReference: jest.fn(),
}));

import { Types } from 'mongoose';
import { useReplicaSet } from '@test/replica-set';
import { createPayout, fetchPayout, findPayoutsByReference, isPayoutConfigured } from '@modules/finance/payout/razorpayX.gateway';
import { settlePayout } from '@modules/finance/payout/payout.settle';
import { EmployeeTargetModel } from '@modules/targets/employeeTarget/employeeTarget.model';
import { todayKey } from '@modules/hr/employee/employee.events';
import { person, type Ctx } from '@modules/hr/employee/__tests__/hr.fixtures';
import { hrPayrollResolvers } from '../../payroll.resolver';
import { HrPayrollEventModel, HrPayrollLineModel, HrPayrollRunModel, HrPayrollVariableClaimModel } from '../../payroll.model';
import { dispatchRun } from '../../payroll.release';
import { completeIfAllPaid } from '../../payroll.settle';
import { BANK, employee } from '../../../__tests__/hr-ops.fixtures';

useReplicaSet();

const Q = hrPayrollResolvers.Query as Record<string, (...a: any[]) => any>;
const M = hrPayrollResolvers.Mutation as Record<string, (...a: any[]) => any>;
const payout = jest.mocked(createPayout);
const OCT = '2026-10';
const NOV = '2026-11';
const stop = () => Promise.reject(new Error('the server stopped'));

beforeEach(() => {
  payout.mockReset().mockImplementation(async (args) => ({ id: `pout_${args.reference}`, status: 'processing', utr: '', failure_reason: '', reference_id: args.reference }));
  jest.mocked(findPayoutsByReference).mockReset().mockResolvedValue([]);
});
afterEach(() => jest.restoreAllMocks());

const statusOf = async (runId: string) => (await HrPayrollRunModel.findById(runId).lean())?.status;
const claimsOf = (runId: string) => HrPayrollVariableClaimModel.countDocuments({ run_id: runId });
const actionsOf = async (runId: string) => (await HrPayrollEventModel.find({ run_id: runId }).sort({ created_at: 1, _id: 1 }).lean()).map((e) => e.action);
const lineOf = (runId: string, employeeId: string) => HrPayrollLineModel.findOne({ run_id: runId, employee_id: employeeId }).lean().orFail();
const approve = (run: { id: string; revision: number }, ctx: Ctx) => M.approveHrPayrollRun({}, { id: run.id, expected_revision: run.revision }, ctx);

async function staff() {
  const hr = await person('Asha', ['HR_MANAGER']);
  const finance = await person('Farah', ['FINANCE_MANAGER']);
  const paid = await employee(hr, 'Meera', { bank: BANK });
  return { hr, finance, paid };
}

/** October and November drafted while Meera's October target is still unpaid, so both carry it. */
async function twoRunsWithOneTarget() {
  const team = await staff();
  const someone = { user_id: new Types.ObjectId(), name: 'Lead', email: null };
  await EmployeeTargetModel.create({
    employee: { user_id: new Types.ObjectId(team.paid.userId), name: 'Meera Nair', email: null },
    month: OCT,
    goals: [{ title: 'Host 4 pods' }],
    status: 'REVIEWED',
    submission: { completion_percent: 80, achievements: [{ title: 'Hosted 3' }], submitted_at: new Date(), submitted_by: new Types.ObjectId(team.paid.userId) },
    review: { comment: 'Fair', reviewed_by: someone, reviewed_at: new Date() },
    assigned_by: someone,
  });
  const october = await M.createHrPayrollRun({}, { month: OCT }, team.hr);
  const november = await M.createHrPayrollRun({}, { month: NOV }, team.hr);
  return { ...team, october, november };
}

it('never completes a payroll that is not released', async () => {
  const { hr } = await staff();
  const run = await M.createHrPayrollRun({}, { month: OCT }, hr);
  const before = await statusOf(run.id);
  await completeIfAllPaid(new Types.ObjectId(run.id));
  expect(await statusOf(run.id)).toBe(before);
  expect(await actionsOf(run.id)).not.toContain('COMPLETED');
});

describe('approving a payroll that pays a target', () => {
  it('keeps the winner’s claim when two people approve it together, so no later payroll pays that target', async () => {
    const { hr, october, november } = await twoRunsWithOneTarget();
    const colleague = await person('Kiran', ['HR_MANAGER']);

    const results = await Promise.allSettled([approve(october, hr), approve(october, colleague)]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { extensions: { code: 'CONFLICT' } } });
    expect(await statusOf(october.id)).toBe('APPROVED');
    expect(await claimsOf(october.id)).toBe(1);
    await expect(approve(november, hr)).rejects.toThrow('already approved in another run');
    expect(await statusOf(november.id)).toBe('DRAFT');
    expect(await claimsOf(october.id)).toBe(1);
  });

  it('approves nothing when it stops before the history is written, and can be approved again', async () => {
    const { hr, october } = await twoRunsWithOneTarget();
    jest.spyOn(HrPayrollEventModel, 'create').mockImplementationOnce(stop as never);

    await expect(approve(october, hr)).rejects.toThrow('the server stopped');
    expect(await statusOf(october.id)).toBe('DRAFT');
    expect(await claimsOf(october.id)).toBe(0);

    await approve(october, hr);
    expect(await statusOf(october.id)).toBe('APPROVED');
    expect(await claimsOf(october.id)).toBe(1);
    expect(await actionsOf(october.id)).toEqual(['CREATED', 'APPROVED']);
  });

  it('stays approved when sending it back stops half way, and frees the target once it goes back', async () => {
    const { hr, october, november } = await twoRunsWithOneTarget();
    await approve(october, hr);
    jest.spyOn(HrPayrollVariableClaimModel, 'deleteMany').mockImplementationOnce(stop as never);

    await expect(M.returnHrPayrollRun({}, { id: october.id, note: 'Recheck the incentive' }, hr)).rejects.toThrow('the server stopped');
    expect(await statusOf(october.id)).toBe('APPROVED');
    expect(await claimsOf(october.id)).toBe(1);

    await M.returnHrPayrollRun({}, { id: october.id, note: 'Recheck the incentive' }, hr);
    expect(await statusOf(october.id)).toBe('DRAFT');
    await expect(approve(november, hr)).resolves.toMatchObject({ status: 'APPROVED' });
  });
});

describe('a salary HR held, in a run that is paid', () => {
  const paidLine = async (line: { line_ref: string }, key: string) =>
    settlePayout({ kind: 'PAYROLL', recordId: line.line_ref, outcome: 'PAID', razorpayPayoutId: `pout_${line.line_ref}`, utr: 'UTR1', dedupeKey: key });

  /** Meera is paid and Ravi held, so the run is complete with Ravi's salary still waiting. */
  async function completedWithOneHeld() {
    const { hr, finance, paid } = await staff();
    const held = await employee(hr, 'Ravi', { bank: BANK });
    const run = await M.createHrPayrollRun({}, { month: OCT }, hr);
    await M.holdHrPayrollLine({}, { line_id: String((await lineOf(run.id, held.id))._id), reason: 'Exit papers awaited' }, hr);
    await approve(await Q.hrPayrollRun({}, { id: run.id }, hr), hr);
    await M.releaseHrPayrollRun({}, { id: run.id, pay_on: todayKey() }, finance);
    await dispatchRun(new Types.ObjectId(run.id as string));
    const line = await lineOf(run.id, paid.id);
    await expect(paidLine(line, 'evt_first')).resolves.toBe('APPLIED');
    expect(await statusOf(run.id)).toBe('COMPLETED');
    return { finance, runId: run.id as string, held: await lineOf(run.id, held.id), heldOf: () => lineOf(run.id, held.id) };
  }
  const payHeld = (line: { _id: unknown }, ctx: Ctx) => M.payHeldHrPayrollLine({}, { line_id: String(line._id), note: 'Papers received' }, ctx);

  it('stays held when reopening the run stops half way, so pressing Pay again still pays it', async () => {
    const { finance, runId, held, heldOf } = await completedWithOneHeld();
    jest.spyOn(HrPayrollRunModel, 'updateOne').mockImplementationOnce(stop as never);

    await expect(payHeld(held, finance)).rejects.toThrow('the server stopped');
    expect((await heldOf()).hold).not.toBeNull();
    expect(await statusOf(runId)).toBe('COMPLETED');

    await expect(payHeld(held, finance)).resolves.toMatchObject({ hold: null, payout: { status: 'PROCESSING' } });
    expect(await statusOf(runId)).toBe('RELEASED');
    await expect(paidLine(held, 'evt_held')).resolves.toBe('APPLIED');
    expect(await statusOf(runId)).toBe('COMPLETED');
  });

  it('is not closed over by a completion that looked for unpaid salaries just before it was freed', async () => {
    const { finance, runId, held, heldOf } = await completedWithOneHeld();
    await HrPayrollRunModel.updateOne({ _id: runId }, { $set: { status: 'RELEASED' } });
    jest.spyOn(HrPayrollLineModel, 'exists').mockImplementationOnce((async () => {
      await payHeld(held, finance);
      return null;
    }) as never);

    await completeIfAllPaid(new Types.ObjectId(runId));

    expect(await statusOf(runId)).toBe('RELEASED');
    expect((await heldOf()).payout).toMatchObject({ status: 'PROCESSING' });
  });

  it('is paid once when two people press Pay together', async () => {
    const { finance, held } = await completedWithOneHeld();
    const before = payout.mock.calls.length;
    // The first press has read the held salary when the second one goes all the way through.
    jest.mocked(isPayoutConfigured).mockImplementationOnce(async () => {
      await payHeld(held, finance);
      return true;
    });

    await expect(payHeld(held, finance)).rejects.toMatchObject({ extensions: { code: 'CONFLICT' } });
    expect(payout.mock.calls).toHaveLength(before + 1);
  });

  it('drops the missing-bank note once there is a bank to pay to, and keeps the others', async () => {
    const { finance, held, heldOf } = await completedWithOneHeld();
    await HrPayrollLineModel.updateOne({ _id: held._id }, { $set: { issues: ['NO_BANK', 'PENDING_LEAVE'] } });
    await payHeld(held, finance);
    expect((await heldOf()).issues).toEqual(['PENDING_LEAVE']);
  });

  it('is sent again under the same key by Retry when Razorpay never got it', async () => {
    const { finance, held, heldOf } = await completedWithOneHeld();
    payout.mockRejectedValueOnce(new Error('fetch failed'));
    await payHeld(held, finance);
    const { idempotencyKey } = payout.mock.calls.at(-1)![0];

    await M.retryHrPayrollPayout({}, { line_id: String(held._id) }, finance);

    expect(payout.mock.calls.at(-1)![0]).toMatchObject({ idempotencyKey, reference: held.line_ref });
    expect((await heldOf()).payout).toMatchObject({ status: 'PROCESSING', attempt: 1, razorpay_payout_id: `pout_${held.line_ref}` });
  });

  it('is looked for at Razorpay before it is sent a second time', async () => {
    const { finance, runId, held, heldOf } = await completedWithOneHeld();
    payout.mockRejectedValueOnce(new Error('fetch failed'));
    await payHeld(held, finance);
    expect((await heldOf()).payout).toMatchObject({ status: 'PROCESSING', razorpay_payout_id: '' });
    const sent = payout.mock.calls.length;
    const found = { id: 'pout_found', status: 'processed', utr: 'UTR9', failure_reason: '', reference_id: held.line_ref };
    jest.mocked(findPayoutsByReference).mockResolvedValue([found]);
    jest.mocked(fetchPayout).mockResolvedValue(found);

    await expect(dispatchRun(new Types.ObjectId(runId))).resolves.toBe(1);

    expect((await heldOf()).payout).toMatchObject({ status: 'PAID', razorpay_payout_id: 'pout_found', utr: 'UTR9' });
    expect(payout.mock.calls).toHaveLength(sent);
    await expect(M.retryHrPayrollPayout({}, { line_id: String(held._id) }, finance)).rejects.toThrow('already paid');
  });
});
