import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { settingsService } from '@modules/platform/settings/settings.service';
import {
  fetchFundAccountValidation,
  payoutSetupGaps,
  type FundAccountValidationSummary,
} from '@modules/finance/payout/razorpayX.gateway';
import { BankCheckAttemptModel, type IBankCheckAttempt } from '@modules/access/verification/bankCheckAttempt.model';
import { bankVerificationInput, destinationLast4, type BankVerificationInput } from '@modules/access/verification/verification.kyc';
import { bankVerdict } from '@modules/access/verification/verification.bank';
import { destinationHash, openValidation, userFacingFailure } from './bankCheck.razorpay';
import { BANK_RECORD_SOURCES, loadBankRecord, type BankRecord, type BankRecordSource } from './bankCheck.records';

/**
 * The ₹1 check of the payout account saved on a partner record (host, venue,
 * e-commerce brand, club admin). The account is always read from the record —
 * a caller names a record, never a destination — and the answer is tied to a
 * fingerprint of those details, so editing them makes the record unverified.
 *
 * Each record is capped per day by the same admin setting a person's own check
 * uses, and a unique index allows one check in flight per record.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** A check with no Razorpay id after this long never reached Razorpay (a crash mid-call). */
const STALE_START_MS = 10 * 60 * 1000;

export type RecordCheckStatus = 'NOT_VERIFIED' | 'IN_PROGRESS' | 'VERIFIED' | 'NAME_MISMATCH' | 'FAILED';

/** Where one attempt stands. Rows from before verdicts were stored read as COMPLETED. Pure. */
export function attemptStatus(attempt: Pick<IBankCheckAttempt, 'state' | 'verdict'>): RecordCheckStatus | 'COMPLETED' {
  if (attempt.state === 'STARTED') return 'IN_PROGRESS';
  if (attempt.verdict === 'MATCHED') return 'VERIFIED';
  if (attempt.verdict === 'MISMATCH') return 'NAME_MISMATCH';
  if (attempt.verdict === 'FAILED' || attempt.state === 'FAILED') return 'FAILED';
  return 'COMPLETED';
}

const refused = (message: string, code: string) => new GraphQLError(message, { extensions: { code } });

async function recordOr404(source: BankRecordSource, recordId: string): Promise<BankRecord> {
  const record = await loadBankRecord(source, recordId);
  if (!record) throw refused('Record not found', 'NOT_FOUND');
  return record;
}

/** The record's account as something that can be checked, or null when it is not filled in. */
function checkable(record: BankRecord): BankVerificationInput | null {
  try {
    return bankVerificationInput(record.bank);
  } catch {
    // Incomplete or old-format details are "nothing to check yet" here; starting a check names the field.
    return null;
  }
}

const latestFor = (source: BankRecordSource, recordId: string, hash: string) =>
  BankCheckAttemptModel.findOne({ source, record_id: new Types.ObjectId(recordId), destination_hash: hash })
    .sort({ created_at: -1 })
    .lean();

export async function recordBankCheckStatus(source: BankRecordSource, recordId: string) {
  const record = await recordOr404(source, recordId);
  const bank = checkable(record);
  const attempt = bank ? await latestFor(source, recordId, destinationHash(bank)) : null;
  return {
    source,
    record_id: recordId,
    can_check: !!bank,
    status: attempt ? attemptStatus(attempt) : 'NOT_VERIFIED',
    account_holder_name: bank?.account_holder_name ?? '',
    registered_name: attempt?.registered_name ?? '',
    destination_last4: bank ? destinationLast4(bank) : '',
    failure_reason: attempt?.failure_reason ?? '',
    checked_at: attempt?.completed_at?.toISOString() ?? null,
  };
}

type RunningAttempt = Pick<IBankCheckAttempt, '_id' | 'account_holder_name' | 'source' | 'user_id'>;

/** Record Razorpay's answer on a partner record's attempt; only a running one moves. */
async function applyToAttempt(attempt: RunningAttempt, validation: FundAccountValidationSummary): Promise<'APPLIED' | 'IGNORED'> {
  const verdict = bankVerdict(validation, attempt.account_holder_name);
  if (!verdict) return 'IGNORED';
  const moved = await BankCheckAttemptModel.updateOne(
    { _id: attempt._id, state: 'STARTED' },
    {
      $set: {
        state: verdict.state === 'FAILED' ? 'FAILED' : 'COMPLETED',
        verdict: verdict.state,
        account_status: validation.account_status,
        registered_name: validation.registered_name,
        failure_reason: verdict.reason,
        completed_at: new Date(),
      },
    }
  );
  if (moved.modifiedCount === 0) return 'IGNORED';
  logs.server.info('bankCheck', 'result', { source: attempt.source, user_id: String(attempt.user_id), outcome: verdict.state });
  return 'APPLIED';
}

/** The webhook's path: null when the answer is not for a partner record's check. */
export async function applyRecordValidation(validation: FundAccountValidationSummary): Promise<'APPLIED' | 'IGNORED' | null> {
  const attempt = await BankCheckAttemptModel.findOne({
    razorpay_validation_id: validation.id,
    source: { $in: BANK_RECORD_SOURCES },
  }).lean();
  return attempt ? applyToAttempt(attempt, validation) : null;
}

async function failAttempt(attemptId: Types.ObjectId, reason: string) {
  await BankCheckAttemptModel.updateOne(
    { _id: attemptId },
    { $set: { state: 'FAILED', verdict: 'FAILED', failure_reason: reason, completed_at: new Date() } }
  );
}

/** Ask Razorpay about the record's running check, or fail one that never reached it. */
async function settleRunning(source: BankRecordSource, recordId: string): Promise<void> {
  const running = await BankCheckAttemptModel.findOne({ source, record_id: new Types.ObjectId(recordId), state: 'STARTED' }).lean();
  if (!running) return;
  if (running.razorpay_validation_id) {
    await applyToAttempt(running, await fetchFundAccountValidation(running.razorpay_validation_id));
  } else if (Date.now() - running.created_at.getTime() > STALE_START_MS) {
    await failAttempt(running._id, 'The check did not start. Please try again.');
  }
}

export async function refreshRecordBankCheck(source: BankRecordSource, recordId: string) {
  await recordOr404(source, recordId);
  await settleRunning(source, recordId);
  return recordBankCheckStatus(source, recordId);
}

/** No money for an answer already held, and no more than the day's cap. */
async function assertMayStart(source: BankRecordSource, recordId: string, hash: string) {
  if ((await latestFor(source, recordId, hash))?.verdict === 'MATCHED') {
    throw refused('This account is already verified.', 'BANK_ALREADY_VERIFIED');
  }
  const [cap, used] = await Promise.all([
    settingsService.getBankVerificationDailyAttempts(),
    BankCheckAttemptModel.countDocuments({
      source,
      record_id: new Types.ObjectId(recordId),
      created_at: { $gte: new Date(Date.now() - DAY_MS) },
    }),
  ]);
  if (used >= cap) {
    throw refused(`This record has used all ${cap} bank checks for today. Please try again tomorrow.`, 'VERIFICATION_ATTEMPTS_EXHAUSTED');
  }
}

export async function startRecordBankCheck(source: BankRecordSource, recordId: string, actorId: string) {
  const record = await recordOr404(source, recordId);
  const bank = bankVerificationInput(record.bank);
  const gaps = await payoutSetupGaps();
  if (gaps.length > 0) {
    logs.server.warn('bankCheck', 'start', { source, record_id: recordId, missing: gaps, msg: 'bank verification is not set up' });
    throw refused('Bank verification is not available right now. Please try again later.', 'SERVICE_UNAVAILABLE');
  }
  await settleRunning(source, recordId);
  const hash = destinationHash(bank);
  await assertMayStart(source, recordId, hash);

  const attemptId = new Types.ObjectId();
  try {
    await BankCheckAttemptModel.create({
      _id: attemptId,
      user_id: record.ownerUserId,
      source,
      record_id: new Types.ObjectId(recordId),
      record_label: record.label.slice(0, 200),
      account_holder_name: bank.account_holder_name,
      payout_method: bank.payout_method,
      ifsc_code: bank.ifsc_code,
      destination_last4: destinationLast4(bank),
      destination_hash: hash,
      initiated_by: new Types.ObjectId(actorId),
    });
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error;
    throw refused('A check for this record is already running.', 'BANK_CHECK_IN_PROGRESS');
  }

  try {
    const { contactId, fundAccountId, validation } = await openValidation({
      bank,
      contactReference: `rec:${recordId}`,
      reference: `rec:${String(attemptId)}`,
      idempotencyKey: `rec-${String(attemptId)}`,
    });
    await BankCheckAttemptModel.updateOne(
      { _id: attemptId },
      { $set: { razorpay_contact_id: contactId, razorpay_fund_account_id: fundAccountId, razorpay_validation_id: validation.id } }
    );
    // A UPI address often resolves at once; apply a final answer straight away.
    await applyToAttempt({ _id: attemptId, account_holder_name: bank.account_holder_name, source, user_id: record.ownerUserId }, validation);
  } catch (error) {
    logs.server.warn('bankCheck', 'start', { source, record_id: recordId, error, msg: 'could not start the check' });
    const reason = userFacingFailure(error);
    await failAttempt(attemptId, reason);
    throw refused(reason, 'BANK_CHECK_FAILED');
  }
  return recordBankCheckStatus(source, recordId);
}
