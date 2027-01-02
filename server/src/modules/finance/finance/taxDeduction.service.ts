import { Types, mongo, type ClientSession } from 'mongoose';
import { logs } from '@observability/log';
import { VenueModel } from '@modules/venues/venue/venue.model';
import { toPaise } from '@utils/money';
import { getFinanceSettings } from './finance.model';
import { PaymentReleaseModel, type IPaymentRelease } from './paymentRelease.model';
import {
  TAX_PAYOUT_KINDS,
  TaxWithholdingLockModel,
  taxDeductionSettingsOf,
  type IReleaseTax,
  type ITaxDeductionSettings,
  type TaxPayoutKind,
} from './taxDeduction.model';
import { approvedGrossPaise, financialYearOf, tcsDue, tdsDue, type TaxDue } from './taxDeduction.math';
import { payeeGstPaise, taxPayeeOf } from './taxDeduction.payee';
import { releasePayout } from './payoutStatement';

const inScope = (kinds: readonly TaxPayoutKind[], kind: IPaymentRelease['kind']) =>
  (kinds as readonly string[]).includes(kind);

const DUPLICATE_KEY = 11000;

/**
 * Write the payee's row before reading their year. Two first-ever approvals both
 * try to insert it, and the loser can be answered with a duplicate key, which
 * MongoDB does not retry inside a transaction: marked transient, so that
 * `withTransaction` runs the whole approval again and finds the row there.
 */
async function lockPayee(userId: string, session: ClientSession | undefined): Promise<void> {
  try {
    await TaxWithholdingLockModel.updateOne({ owner_user_id: userId }, { $inc: { seq: 1 } }, { upsert: true, session });
  } catch (error) {
    if (error instanceof mongo.MongoServerError && error.code === DUPLICATE_KEY) {
      error.addErrorLabel('TransientTransactionError');
    }
    throw error;
  }
}

interface YearSoFar {
  priorPaise: number;
  deferredPaise: number;
  hasDeducted: boolean;
  /** TDS that fell due on earlier payouts too small to hold it. */
  owedPaise: number;
}

/**
 * What this payee has already been paid this financial year, across their own
 * host and seller payouts and the venues they own. Payouts approved while TDS
 * was off count towards the threshold but are never taxed after the fact.
 */
async function yearSoFar(
  release: IPaymentRelease,
  userId: string,
  pan: string,
  rules: ITaxDeductionSettings,
  session: ClientSession | undefined
): Promise<YearSoFar> {
  const owner = new Types.ObjectId(userId);
  const venues = await VenueModel.find({ $or: [{ owner_user_id: owner }, ...(pan ? [{ pan }] : [])] })
    .select('_id pan')
    .lean<{ _id: Types.ObjectId; pan?: string }[]>();
  // A venue filed under another PAN is another taxpayer.
  const venueIds = venues.filter((v) => !pan || !v.pan || v.pan === pan).map((v) => v._id);
  const { from, to } = financialYearOf(release.reviewed_at ?? new Date());
  const rows = await PaymentReleaseModel.find({
    _id: { $ne: release._id },
    status: 'APPROVED',
    reviewed_at: { $gte: from, $lt: to },
    $or: [
      { host_user_id: owner, kind: { $in: ['HOST_PAYMENT', 'ECOMM_PAYMENT'] } },
      { venue_id: { $in: venueIds }, kind: 'VENUE_BILLING' },
    ],
  })
    .select('kind amount_requested approved_amount breakdown sale_gross_amount tax')
    .session(session ?? null)
    .lean<IPaymentRelease[]>();
  const year: YearSoFar = { priorPaise: 0, deferredPaise: 0, hasDeducted: false, owedPaise: 0 };
  let owed = 0;
  for (const row of rows) {
    const tax = row.tax;
    if (!inScope(rules.tds_payout_kinds, row.kind) || (tax?.payee_pan && pan && tax.payee_pan !== pan)) continue;
    const taxable = tax ? toPaise(tax.taxable_amount) : approvedGrossPaise(row, rules.host_base);
    year.priorPaise += taxable;
    if (tax?.tds_status === 'BELOW_THRESHOLD') year.deferredPaise += taxable;
    if (tax?.tds_status === 'DEDUCTED') year.hasDeducted = true;
    owed += toPaise(tax?.tds_due_amount) - toPaise(tax?.tds_amount);
  }
  year.owedPaise = Math.max(0, owed);
  return year;
}

const NOT_APPLICABLE: TaxDue<'NOT_APPLICABLE'> = { status: 'NOT_APPLICABLE', ratePct: 0, duePaise: 0 };

/** The record of what to withhold from one approved payout. Neither tax can take more than is being paid. */
async function taxOn(
  release: IPaymentRelease,
  userId: string,
  rules: ITaxDeductionSettings,
  takes: { tds: boolean; tcs: boolean },
  session: ClientSession | undefined
): Promise<IReleaseTax> {
  const fs = await getFinanceSettings();
  const payee = await taxPayeeOf(release, userId);
  const grossPaise = approvedGrossPaise(release, rules.host_base);
  const gstPaise = await payeeGstPaise(release, payee, userId, grossPaise, fs, session);
  const taxablePaise = grossPaise - gstPaise;
  const year = takes.tds ? await yearSoFar(release, userId, payee.pan, rules, session) : null;
  const tds = year ? tdsDue(rules, { taxablePaise, pan: payee.pan, ...year }) : NOT_APPLICABLE;
  const tcs = takes.tcs
    ? tcsDue(rules.tcs_rate_pct, { taxablePaise, gstin: payee.gstin, composition: payee.composition })
    : NOT_APPLICABLE;
  // Neither tax can take what GST on top of the commission already has.
  const payoutPaise = toPaise(releasePayout(release));
  const tdsPaise = Math.min(payoutPaise, tds.duePaise + (year?.owedPaise ?? 0));
  const tcsPaise = Math.min(payoutPaise - tdsPaise, tcs.duePaise);
  return {
    payee_pan: payee.pan,
    pan_source: payee.pan_source,
    payee_gstin: payee.gstin,
    gross_amount: grossPaise / 100,
    gst_excluded_amount: gstPaise / 100,
    taxable_amount: taxablePaise / 100,
    tds_status: tds.status,
    tds_rate_pct: tds.ratePct,
    tds_due_amount: tds.duePaise / 100,
    tds_amount: tdsPaise / 100,
    tcs_status: tcs.status,
    tcs_rate_pct: tcs.ratePct,
    tcs_due_amount: tcs.duePaise / 100,
    tcs_amount: tcsPaise / 100,
    total_amount: (tdsPaise + tcsPaise) / 100,
  };
}

/**
 * Record on a just-approved payout the TDS and TCS to withhold from it, and
 * answer the release as it now stands. Runs inside the approval's transaction,
 * once: a release leaves PENDING once, and a record already there is never
 * worked out again. With both switches off nothing is read or written.
 */
export async function withholdTax(
  release: IPaymentRelease,
  userId: string,
  session: ClientSession | undefined
): Promise<IPaymentRelease> {
  const rules = taxDeductionSettingsOf(await getFinanceSettings());
  const takes = {
    tds: rules.tds_enabled && inScope(rules.tds_payout_kinds, release.kind),
    tcs: rules.tcs_enabled && inScope(rules.tcs_payout_kinds, release.kind),
  };
  const possible = (TAX_PAYOUT_KINDS as readonly string[]).includes(release.kind);
  if (!possible || (!takes.tds && !takes.tcs) || release.tax) return release;
  await lockPayee(userId, session);
  const tax = await taxOn(release, userId, rules, takes, session);
  const saved = await PaymentReleaseModel.findOneAndUpdate(
    { _id: release._id },
    { $set: { tax } },
    { new: true, runValidators: true, session }
  );
  logs.server.info('paymentRelease', 'withholdTax', {
    release_id: release.release_id,
    tds_amount: tax.tds_amount,
    tcs_amount: tax.tcs_amount,
    tds_status: tax.tds_status,
    tcs_status: tax.tcs_status,
  });
  return saved ?? release;
}
