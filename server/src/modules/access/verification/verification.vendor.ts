import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { logs } from '@observability/log';
import { UserModel } from '@modules/access/user/user.model';
import { OTP_6_PATTERN } from '@utils/field-formats';
import { KYC_ADAPTERS, kycVendorConfig } from './kycVendor/kycVendor.config';
import { isKycVendor, KycVendorError, type AadhaarVerifyResult, type KycVendor, type KycVendorAdapter, type PanCheckResult } from './kycVendor/kycVendor.types';
import { activeKycVendor, kycVendorDailyAttempts } from './verification.settings';
import { alreadyVerified, claimForSubmit, underReview } from './verification.claim';
import { UserVerificationModel, type VendorCheckState } from './verification.model';
import { namesMatch } from './verification.nameMatch';
import { aadhaarLast4 } from './verification.kyc';
import {
  AADHAAR_OTP_TTL_MS,
  consumeAadhaarOtp,
  logVerification,
  pendingAadhaarOtp,
  vendorCallsToday,
} from './verificationLog.service';
import { VerificationLogModel } from './verificationLog.model';

/**
 * PAN and Aadhaar checks by the active outside vendor (Onboarding >
 * Verification > Settings).
 *
 * The vendor's record is compared with the PROFILE name, never a name typed in
 * the same request — otherwise anyone could pass a check by typing whatever the
 * record says. A match approves at once; another name, or a vendor that could
 * not answer, leaves the row PENDING for an admin, exactly as a manual
 * submission would be. Only a vendor's clear "no such PAN" rejects.
 */

/** Wrong OTPs one Aadhaar request may take before a new OTP has to be asked for. */
export const MAX_WRONG_OTPS = 3;

const gqlError = (message: string, code: string, extra: Record<string, unknown> = {}) =>
  new GraphQLError(message, { extensions: { code, ...extra } });

interface Profile {
  name: string;
  dob: Date | null;
}

async function profileOf(userId: string): Promise<Profile> {
  const user = await UserModel.findById(userId)
    .select('profile.first_name profile.last_name profile.dob')
    .lean<{ profile?: { first_name?: string | null; last_name?: string | null; dob?: Date | null } | null } | null>();
  const profile = user?.profile;
  return {
    name: [profile?.first_name, profile?.last_name].filter(Boolean).join(' ').trim(),
    dob: profile?.dob ?? null,
  };
}

/** Refuse a vendor call past the person's daily cap. */
async function assertVendorCallsLeft(userId: string) {
  const [cap, used] = await Promise.all([kycVendorDailyAttempts(), vendorCallsToday(userId)]);
  if (used >= cap) {
    throw gqlError(`You have used all ${cap} verification checks for today. Please try again tomorrow.`, 'VERIFICATION_ATTEMPTS_EXHAUSTED', {
      attempts_cap: cap,
    });
  }
}

/** The vendor's answer as the row's state and status. Pure. */
export function panVerdict(result: PanCheckResult, profileName: string): { state: VendorCheckState; status: 'APPROVED' | 'PENDING' | 'REJECTED'; registered: string; reason: string } {
  if (result.outcome === 'INVALID') {
    return { state: 'INVALID', status: 'REJECTED', registered: '', reason: 'The Income Tax records have no valid PAN with this number.' };
  }
  const registered = result.registered_name ?? '';
  let matched = result.name_matched;
  if (matched === null) matched = Boolean(registered && profileName && namesMatch(profileName, registered));
  return matched
    ? { state: 'MATCHED', status: 'APPROVED', registered, reason: '' }
    : { state: 'MISMATCH', status: 'PENDING', registered, reason: '' };
}

/**
 * Check a PAN just claimed (row PENDING, vendor_check IN_PROGRESS) with the
 * vendor and settle the row. The update is guarded on that state, so an admin
 * verdict given meanwhile is never overwritten.
 */
export async function checkPanWithVendor(userId: string, vendor: KycVendor, pan: string): Promise<void> {
  const [cfg, profile] = await Promise.all([kycVendorConfig(vendor), profileOf(userId)]);
  const testMode = cfg.test_mode === 'true';
  const base = { user_id: userId, type: 'PAN' as const, vendor, action: 'PAN_CHECK' as const, detail_last4: pan.slice(-4), test_mode: testMode };
  let set: Record<string, unknown>;
  try {
    const verdict = panVerdict(await KYC_ADAPTERS[vendor].verifyPan(cfg, { pan, name: profile.name, dob: profile.dob }), profile.name);
    set = {
      status: verdict.status,
      reject_reason: verdict.status === 'REJECTED' ? verdict.reason : null,
      reviewed_at: verdict.status === 'PENDING' ? null : new Date(),
      'vendor_check.state': verdict.state,
      'vendor_check.registered_name': verdict.registered,
      'vendor_check.failure_reason': verdict.reason,
    };
    await logVerification({ ...base, outcome: verdict.state, message: verdict.registered ? `Record name: ${verdict.registered}` : verdict.reason });
  } catch (error) {
    if (!(error instanceof KycVendorError)) throw error;
    logs.server.warn('verification', 'pan-vendor', { user_id: userId, vendor, error });
    set = { 'vendor_check.state': 'ERROR', 'vendor_check.failure_reason': error.message };
    await logVerification({ ...base, outcome: 'ERROR', message: error.message });
  }
  await UserVerificationModel.updateOne(
    { user_id: new Types.ObjectId(userId), type: 'PAN', status: 'PENDING', 'vendor_check.state': 'IN_PROGRESS' },
    { $set: { ...set, 'vendor_check.checked_at': new Date() } }
  );
}

/** May this person's PAN go to the vendor now? The vendor, or null for a manual review. */
export async function panVendorFor(userId: string, hasDocument: boolean): Promise<KycVendor | null> {
  const vendor = await activeKycVendor();
  if (!vendor) return null;
  try {
    await assertVendorCallsLeft(userId);
  } catch (error) {
    // Out of checks: a card on file can still go to an admin.
    if (hasDocument) return null;
    throw error;
  }
  return vendor;
}

type AadhaarOtpFlow = NonNullable<KycVendorAdapter['aadhaarOtp']>;

const otpUnavailable = () => gqlError('Aadhaar OTP is not available right now. Upload your Aadhaar card instead.', 'FAILED_PRECONDITION');

/** A vendor's Aadhaar OTP flow, or a refusal telling the person to upload the card. */
function otpFlowOf(vendor: unknown): { vendor: KycVendor; flow: AadhaarOtpFlow } {
  const flow = isKycVendor(vendor) ? KYC_ADAPTERS[vendor].aadhaarOtp : undefined;
  if (!isKycVendor(vendor) || !flow) throw otpUnavailable();
  return { vendor, flow };
}

/** The person's Aadhaar row may take a new submission (not approved, not under review). */
async function assertAadhaarOpen(userId: string) {
  const row = await UserVerificationModel.findOne({ user_id: new Types.ObjectId(userId), type: 'AADHAAR' }).select('status').lean();
  if (row?.status === 'APPROVED') throw alreadyVerified();
  if (row?.status === 'PENDING') throw underReview();
}

/** Send an OTP to the mobile number linked with this Aadhaar. Only the last four digits are kept. */
export async function requestAadhaarOtp(userId: string, aadhaarNumber: string) {
  const last4 = aadhaarLast4(aadhaarNumber);
  const { vendor, flow } = otpFlowOf(await activeKycVendor());
  await assertAadhaarOpen(userId);
  await assertVendorCallsLeft(userId);
  const cfg = await kycVendorConfig(vendor);
  const base = { user_id: userId, type: 'AADHAAR' as const, vendor, action: 'AADHAAR_OTP' as const, detail_last4: last4, test_mode: cfg.test_mode === 'true' };
  const digits = aadhaarNumber.replaceAll(/[\s-]/g, '');
  try {
    const result = await flow.request(cfg, digits);
    if (result.outcome === 'INVALID') {
      await logVerification({ ...base, outcome: 'INVALID', message: result.reason });
      throw gqlError(result.reason, 'BAD_USER_INPUT', { field: 'aadhaar_number' });
    }
    await logVerification({ ...base, outcome: 'SENT', reference_id: result.reference_id, message: 'OTP sent' });
  } catch (error) {
    if (!(error instanceof KycVendorError)) throw error;
    logs.server.warn('verification', 'aadhaar-otp', { user_id: userId, vendor, error });
    await logVerification({ ...base, outcome: 'ERROR', message: error.message });
    throw gqlError('We could not send the OTP right now. Please try again later or upload your Aadhaar card.', 'SERVICE_UNAVAILABLE');
  }
  return { aadhaar_last4: last4, expires_in_seconds: AADHAAR_OTP_TTL_MS / 1000 };
}

/** Wrong OTPs typed since this OTP was sent. */
const wrongOtpsSince = (userId: string, since: Date) =>
  VerificationLogModel.countDocuments({ user_id: new Types.ObjectId(userId), action: 'AADHAAR_VERIFY', outcome: 'WRONG_OTP', created_at: { $gte: since } });

type PendingOtp = NonNullable<Awaited<ReturnType<typeof pendingAadhaarOtp>>>;
type VerifyLog = Omit<Parameters<typeof logVerification>[0], 'outcome'>;

/** The vendor's verdict on the OTP; a vendor that cannot answer is logged and refused. */
async function askVendor(flow: AadhaarOtpFlow, pending: PendingOtp, vendor: KycVendor, code: string, base: VerifyLog): Promise<AadhaarVerifyResult> {
  try {
    return await flow.verify(await kycVendorConfig(vendor), pending.reference_id, code);
  } catch (error) {
    if (!(error instanceof KycVendorError)) throw error;
    logs.server.warn('verification', 'aadhaar-verify', { user_id: base.user_id, vendor, error });
    await logVerification({ ...base, outcome: 'ERROR', message: error.message });
    throw gqlError('We could not check the OTP right now. Please try again in a moment.', 'SERVICE_UNAVAILABLE');
  }
}

/** A wrong OTP: logged, and after {@link MAX_WRONG_OTPS} the OTP is spent. Always throws. */
async function refuseWrongOtp(userId: string, pending: PendingOtp, reason: string, base: VerifyLog): Promise<never> {
  await logVerification({ ...base, outcome: 'WRONG_OTP', message: reason });
  if ((await wrongOtpsSince(userId, pending.created_at)) >= MAX_WRONG_OTPS) {
    await consumeAadhaarOtp(pending._id);
    throw gqlError('That OTP was wrong too many times. Ask for a new one.', 'BAD_USER_INPUT', { field: 'otp' });
  }
  throw gqlError('The OTP is wrong. Check it and try again.', 'BAD_USER_INPUT', { field: 'otp' });
}

/** Verify the OTP; a matching UIDAI name approves the Aadhaar, another name sends it to an admin. */
export async function verifyAadhaarOtp(userId: string, otp: string) {
  const code = String(otp).trim();
  if (!OTP_6_PATTERN.test(code)) throw gqlError('Enter the 6-digit OTP.', 'BAD_USER_INPUT', { field: 'otp' });
  const pending = await pendingAadhaarOtp(userId);
  if (!pending) throw gqlError('This OTP has expired. Ask for a new one.', 'BAD_USER_INPUT', { field: 'otp' });
  const { vendor, flow } = otpFlowOf(pending.vendor);
  const base: VerifyLog = { user_id: userId, type: 'AADHAAR', vendor, action: 'AADHAAR_VERIFY', detail_last4: pending.detail_last4, test_mode: pending.test_mode };

  const result = await askVendor(flow, pending, vendor, code, base);
  if (result.outcome === 'WRONG_OTP') return refuseWrongOtp(userId, pending, result.reason, base);

  await consumeAadhaarOtp(pending._id);
  const profile = await profileOf(userId);
  const matched = Boolean(profile.name && namesMatch(profile.name, result.registered_name));
  const state: VendorCheckState = matched ? 'MATCHED' : 'MISMATCH';
  const now = new Date();
  await claimForSubmit(
    userId,
    'AADHAAR',
    {
      status: matched ? 'APPROVED' : 'PENDING',
      document_url: null,
      aadhaar_last4: pending.detail_last4,
      reject_reason: null,
      reviewed_by: null,
      reviewed_at: matched ? now : null,
      vendor_check: { vendor, state, registered_name: result.registered_name, failure_reason: '', test_mode: pending.test_mode, checked_at: now },
    },
    { lockApproved: true }
  );
  await logVerification({ ...base, outcome: state, message: `UIDAI name: ${result.registered_name}` });
}
