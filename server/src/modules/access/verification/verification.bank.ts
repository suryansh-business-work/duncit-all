import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { settingsService } from '@modules/platform/settings/settings.service';
import {
  createContact,
  createFundAccount,
  createFundAccountValidation,
  fetchFundAccountValidation,
  isPayoutConfigured,
  type FundAccountValidationSummary,
  type PayoutDestination,
} from '@modules/finance/payout/razorpayX.gateway';
import type { BankAccountInput } from '@modules/finance/finance/bankAccount';
import { BankCheckAttemptModel } from './bankCheckAttempt.model';
import { UserVerificationModel, type BankCheckState } from './verification.model';
import { bankVerificationInput, destinationLast4, type BankVerificationInput } from './verification.kyc';
import { namesMatch } from './verification.nameMatch';
import { claimForSubmit } from './verification.claim';
import { logVerification } from './verificationLog.service';

/**
 * The ₹1 bank check behind a BANK_ACCOUNT verification (Razorpay Fund Account
 * Validation).
 *
 *  1. The daily cap is checked, then the verification row is claimed — that
 *     claim is what stops a second check starting while one is in flight.
 *  2. An attempt row is written BEFORE Razorpay is called, so every check that
 *     could cost money counts against the cap and leaves a trail.
 *  3. Razorpay answers through the `fund_account.validation.*` webhook, or the
 *     person's "Check status" ({@link refreshBankCheck}) asks for the answer.
 *     Both go through {@link applyValidation}, which only ever moves a row still
 *     IN_PROGRESS for that very attempt — so a redelivery, or a late answer to
 *     an attempt the person already replaced, changes nothing.
 *
 * The bank's answer decides: a confirmed account whose registered name matches
 * the typed name is approved; another name goes to an admin; an account the bank
 * could not confirm is rejected so the person can correct it.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** A check with no Razorpay id after this long never reached Razorpay (a crash mid-call). */
const STALE_START_MS = 10 * 60 * 1000;

const TYPE = 'BANK_ACCOUNT' as const;

/** Checks started in the last 24 hours. */
const attemptsUsed = (userId: string) =>
  BankCheckAttemptModel.countDocuments({ user_id: new Types.ObjectId(userId), created_at: { $gte: new Date(Date.now() - DAY_MS) } });

/** Checks the person may still start today (never negative). `userId` must be a valid id. */
export async function attemptsLeftToday(userId: string): Promise<number> {
  const [cap, used] = await Promise.all([settingsService.getBankVerificationDailyAttempts(), attemptsUsed(userId)]);
  return Math.max(0, cap - used);
}

const destinationOf = (bank: BankVerificationInput): PayoutDestination =>
  bank.payout_method === 'UPI'
    ? { kind: 'UPI', name: bank.account_holder_name, upi_id: bank.upi_id }
    : { kind: 'BANK', name: bank.account_holder_name, account_number: bank.account_number, ifsc: bank.ifsc_code };

/** What the bank's answer means for the verification. Pure. */
export interface BankVerdict {
  status: 'APPROVED' | 'PENDING' | 'REJECTED';
  state: Exclude<BankCheckState, 'IN_PROGRESS'>;
  reason: string;
}

export function bankVerdict(validation: FundAccountValidationSummary, typedName: string): BankVerdict | null {
  if (validation.status === 'failed') {
    return { status: 'REJECTED', state: 'FAILED', reason: validation.failure_reason || 'The bank could not confirm this account.' };
  }
  if (validation.status !== 'completed') return null;
  if (validation.account_status !== 'active') {
    return { status: 'REJECTED', state: 'FAILED', reason: 'The bank says this account does not exist or is not active.' };
  }
  if (namesMatch(typedName, validation.registered_name)) return { status: 'APPROVED', state: 'MATCHED', reason: '' };
  return { status: 'PENDING', state: 'MISMATCH', reason: '' };
}

/**
 * Apply Razorpay's answer to the check it belongs to. Idempotent: the attempt
 * log is overwritten with the same values, and the verification row only moves
 * while it is still IN_PROGRESS for this attempt. 'IGNORED' when the answer is
 * not final yet, not ours, or already applied.
 */
export async function applyValidation(validation: FundAccountValidationSummary): Promise<'APPLIED' | 'IGNORED'> {
  if (!validation.id) return 'IGNORED';
  const row = await UserVerificationModel.findOne({
    type: TYPE,
    'bank_check.razorpay_validation_id': validation.id,
    'bank_check.state': 'IN_PROGRESS',
  }).lean();
  const verdict = bankVerdict(validation, row?.bank?.account_holder_name ?? '');
  if (!verdict) return 'IGNORED';
  const now = new Date();
  await BankCheckAttemptModel.updateOne(
    { razorpay_validation_id: validation.id },
    {
      $set: {
        state: verdict.state === 'FAILED' ? 'FAILED' : 'COMPLETED',
        account_status: validation.account_status,
        registered_name: validation.registered_name,
        failure_reason: verdict.reason,
        completed_at: now,
      },
    }
  );
  if (!row) return 'IGNORED';
  const moved = await UserVerificationModel.updateOne(
    { _id: row._id, 'bank_check.razorpay_validation_id': validation.id, 'bank_check.state': 'IN_PROGRESS' },
    {
      $set: {
        status: verdict.status,
        reject_reason: verdict.status === 'REJECTED' ? verdict.reason : null,
        reviewed_at: verdict.status === 'PENDING' ? null : now,
        'bank_check.state': verdict.state,
        'bank_check.registered_name': validation.registered_name,
        'bank_check.failure_reason': verdict.reason,
        'bank_check.checked_at': now,
      },
    }
  );
  if (moved.modifiedCount === 0) return 'IGNORED';
  logs.server.info('verification', 'bank-check', { user_id: String(row.user_id), outcome: verdict.state });
  await logVerification({
    user_id: String(row.user_id),
    type: TYPE,
    vendor: 'RAZORPAY',
    action: 'BANK_CHECK',
    outcome: verdict.state,
    message: verdict.reason || `Bank name: ${validation.registered_name}`,
    detail_last4: destinationLast4(row.bank),
  });
  return 'APPLIED';
}

/** The message a person sees when Razorpay refused the request. Config problems stay in the log. */
const REFUSED_PREFIX = 'RazorpayX rejected the request: ';

function userFacingFailure(error: unknown): string {
  if (error instanceof GraphQLError && error.extensions.razorpay_status === 400 && error.message.startsWith(REFUSED_PREFIX)) {
    return `The bank details were refused: ${error.message.slice(REFUSED_PREFIX.length)}`;
  }
  return 'We could not check this account right now. Please try again later.';
}

/** Mark a check that never got an answer as failed, so the person may try again. */
async function failCheck(userId: string, attemptId: Types.ObjectId, reason: string) {
  const now = new Date();
  await Promise.all([
    BankCheckAttemptModel.updateOne({ _id: attemptId }, { $set: { state: 'FAILED', failure_reason: reason, completed_at: now } }),
    UserVerificationModel.updateOne(
      { user_id: new Types.ObjectId(userId), type: TYPE, 'bank_check.attempt_id': attemptId, 'bank_check.state': 'IN_PROGRESS' },
      { $set: { status: 'REJECTED', reject_reason: reason, 'bank_check.state': 'FAILED', 'bank_check.failure_reason': reason, 'bank_check.checked_at': now } }
    ),
  ]);
}

const exhausted = (cap: number) =>
  new GraphQLError(`You have used all ${cap} bank checks for today. Please try again tomorrow.`, {
    extensions: { code: 'VERIFICATION_ATTEMPTS_EXHAUSTED', attempts_cap: cap },
  });

/** Start a ₹1 check for the bank account or UPI ID the person typed. */
export async function startBankCheck(userId: string, raw: BankAccountInput): Promise<void> {
  const bank = bankVerificationInput(raw);
  if (!(await isPayoutConfigured())) {
    throw new GraphQLError('Bank verification is not available right now. Please try again later.', {
      extensions: { code: 'SERVICE_UNAVAILABLE' },
    });
  }
  const cap = await settingsService.getBankVerificationDailyAttempts();
  if ((await attemptsUsed(userId)) >= cap) throw exhausted(cap);

  const attemptId = new Types.ObjectId();
  await claimForSubmit(userId, TYPE, {
    status: 'PENDING',
    bank,
    document_url: null,
    reject_reason: null,
    reviewed_by: null,
    reviewed_at: null,
    bank_check: { state: 'IN_PROGRESS', attempt_id: attemptId, razorpay_validation_id: '', registered_name: '', failure_reason: '', checked_at: null },
  });
  await BankCheckAttemptModel.create({
    _id: attemptId,
    user_id: new Types.ObjectId(userId),
    payout_method: bank.payout_method,
    destination_last4: destinationLast4(bank),
  });
  await logVerification({ user_id: userId, type: TYPE, vendor: 'RAZORPAY', action: 'BANK_CHECK', outcome: 'IN_PROGRESS', message: `₹1 check started (${bank.payout_method})`, detail_last4: destinationLast4(bank) });

  try {
    const contactId = await createContact({ name: bank.account_holder_name, reference: `kyc:${userId}` });
    const fundAccountId = await createFundAccount(contactId, destinationOf(bank));
    const validation = await createFundAccountValidation({
      fundAccountId,
      reference: `kyc:${String(attemptId)}`,
      idempotencyKey: `kyc-${String(attemptId)}`,
    });
    await Promise.all([
      BankCheckAttemptModel.updateOne(
        { _id: attemptId },
        { $set: { razorpay_contact_id: contactId, razorpay_fund_account_id: fundAccountId, razorpay_validation_id: validation.id } }
      ),
      UserVerificationModel.updateOne(
        { user_id: new Types.ObjectId(userId), type: TYPE, 'bank_check.attempt_id': attemptId },
        { $set: { 'bank_check.razorpay_validation_id': validation.id } }
      ),
    ]);
    // A UPI address often resolves at once; apply a final answer straight away.
    await applyValidation(validation);
  } catch (error) {
    logs.server.warn('verification', 'bank-check', { user_id: userId, error, msg: 'could not start the check' });
    const reason = userFacingFailure(error);
    await failCheck(userId, attemptId, reason);
    await logVerification({ user_id: userId, type: TYPE, vendor: 'RAZORPAY', action: 'BANK_CHECK', outcome: 'FAILED', message: reason, detail_last4: destinationLast4(bank) });
    throw new GraphQLError(reason, { extensions: { code: 'BANK_CHECK_FAILED' } });
  }
}

/**
 * Ask Razorpay for the answer to the person's check in progress — the path for
 * a webhook that has not arrived. A check that never reached Razorpay is failed
 * once it is stale, so nobody is stuck "checking" forever.
 */
export async function refreshBankCheck(userId: string): Promise<void> {
  if (!Types.ObjectId.isValid(userId)) return;
  const row = await UserVerificationModel.findOne({ user_id: new Types.ObjectId(userId), type: TYPE }).lean();
  const check = row?.bank_check;
  if (check?.state !== 'IN_PROGRESS' || !check.attempt_id) return;
  if (!check.razorpay_validation_id) {
    // Mongoose stamps updated_at on every write, so the claim set it.
    const startedAt = Number((row as { updated_at?: Date }).updated_at);
    if (Date.now() - startedAt > STALE_START_MS) {
      await failCheck(userId, check.attempt_id, 'The check did not start. Please try again.');
    }
    return;
  }
  await applyValidation(await fetchFundAccountValidation(check.razorpay_validation_id));
}
