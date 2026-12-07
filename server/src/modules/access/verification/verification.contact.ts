import { GraphQLError } from 'graphql';
import { UserModel } from '@modules/access/user/user.model';
import { numberHeldElsewhere } from '@modules/access/user/number-owner';
import { userAuditService } from '@modules/access/userAudit/userAudit.service';
import { anyDelivered, deliberatelyStubbed, normalizePhone, otpService } from '@modules/platform/otp/otp.service';
import type { OtpMedium, OtpPurpose } from '@modules/platform/otp/otp.model';
import { maskTail } from './verification.kyc';
import { logVerification } from './verificationLog.service';
import type { VerificationLogAction, VerificationLogVendor } from './verificationLog.model';
import { toPub, type ViewOptions } from './verification.view';

/**
 * PHONE and WHATSAPP on the Verification page: the numbers ALREADY on the
 * account, proved by a code sent to them — the contact number by SMS (MSG91),
 * the WhatsApp number by a WhatsApp message (AiSensy).
 *
 * Moving a number is contactChange's job; this file never writes a number, only
 * the stamp that says somebody answered on it. The number a code goes to is
 * read from the account, never taken from the caller, so these mutations cannot
 * send a code anywhere the person has not already put on their own account.
 */

export type ContactField = 'PHONE' | 'WHATSAPP';

const CONTACT: Record<
  ContactField,
  {
    purpose: OtpPurpose;
    medium: OtpMedium;
    vendor: VerificationLogVendor;
    sendAction: VerificationLogAction;
    verifyAction: VerificationLogAction;
    numberPath: string;
    extensionPath: string;
    missing: string;
  }
> = {
  PHONE: {
    purpose: 'PHONE_VERIFY',
    medium: 'SMS',
    vendor: 'MSG91',
    sendAction: 'PHONE_OTP',
    verifyAction: 'PHONE_VERIFY',
    numberPath: 'auth.phone.number',
    extensionPath: 'auth.phone.extension',
    missing: 'Add your phone number in your profile first',
  },
  WHATSAPP: {
    purpose: 'WHATSAPP_VERIFY',
    medium: 'WHATSAPP',
    vendor: 'AISENSY',
    sendAction: 'WHATSAPP_OTP',
    verifyAction: 'WHATSAPP_VERIFY',
    numberPath: 'communication.whatsapp.number',
    extensionPath: 'communication.whatsapp.extension',
    missing: 'Add your WhatsApp number in your profile first',
  },
};

/** The two number blocks of a user document, as much as this file reads. */
export interface ContactUser {
  profile?: { first_name?: string | null } | null;
  auth?: { phone?: { extension?: string | null; number?: string | null; is_verified?: boolean | null } | null } | null;
  communication?: { whatsapp?: { extension?: string | null; number?: string | null; verified_at?: Date | null } | null } | null;
}

/** The fields {@link contactRow} and the code flow read off a user. */
export const CONTACT_USER_FIELDS = 'profile.first_name auth.phone communication.whatsapp';

interface NumberOnFile {
  extension: string;
  number: string;
  verified: boolean;
}

/** One of the account's numbers, and whether a code has proved it. Pure. */
export function numberOnFile(user: ContactUser | null | undefined, field: ContactField): NumberOnFile {
  if (field === 'PHONE') {
    const phone = user?.auth?.phone;
    return { extension: phone?.extension ?? '', number: phone?.number ?? '', verified: Boolean(phone?.is_verified) };
  }
  const whatsapp = user?.communication?.whatsapp;
  return { extension: whatsapp?.extension ?? '', number: whatsapp?.number ?? '', verified: Boolean(whatsapp?.verified_at) };
}

/**
 * The PHONE / WHATSAPP row. Never stored: it is read off the user, VERIFIED_BY_APP
 * once a code proved the number, NOT_SUBMITTED until then (or while there is no
 * number). The person sees the number masked to its last four, staff whole. Pure.
 */
export function contactRow(field: ContactField, user: ContactUser | null | undefined, options: ViewOptions = {}) {
  const onFile = numberOnFile(user, field);
  const shown = options.reveal ? onFile.number : maskTail(onFile.number);
  return {
    ...toPub(field, null, options),
    status: onFile.number && onFile.verified ? 'VERIFIED_BY_APP' : 'NOT_SUBMITTED',
    contact_number: onFile.number ? `${onFile.extension} ${shown}`.trim() : null,
  };
}

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
const conflict = (message: string) => new GraphQLError(message, { extensions: { code: 'CONFLICT' } });

/** The number a code may go to: on the account, not yet proved, and nobody else's. */
async function provableNumber(userId: string, field: ContactField) {
  const user = await UserModel.findById(userId).select(CONTACT_USER_FIELDS).lean<ContactUser>();
  if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
  const onFile = numberOnFile(user, field);
  if (!onFile.number) throw badInput(CONTACT[field].missing);
  if (onFile.verified) throw badInput('This number is already verified');
  const phone = normalizePhone(onFile.extension, onFile.number);
  // A number that reaches another account cannot be proved as this one's.
  if (await numberHeldElsewhere(phone.phone_extension, phone.phone_number, userId)) {
    throw conflict('This number is linked to another account. Change it in your profile first.');
  }
  return { user, onFile, phone };
}

/** Send a code to the account's own phone (SMS) or WhatsApp number. */
export async function requestNumberOtp(userId: string, field: ContactField) {
  const spec = CONTACT[field];
  const { user, phone } = await provableNumber(userId, field);
  const log = { user_id: userId, type: field, vendor: spec.vendor, action: spec.sendAction, detail_last4: phone.phone_number.slice(-4) };
  const issued = await otpService.request({
    purpose: spec.purpose,
    mediums: [spec.medium],
    phone_extension: phone.phone_extension,
    phone_number: phone.phone_number,
    recipient_name: user.profile?.first_name ?? '',
    context: { field, user_id: userId },
    requested_by: userId,
  });
  const stubbed = deliberatelyStubbed(issued.deliveries);
  if (!anyDelivered(issued.deliveries) && !stubbed) {
    const reason = issued.deliveries.find((d) => d.reason)?.reason ?? '';
    await logVerification({ ...log, outcome: 'ERROR', message: reason });
    throw new GraphQLError('We could not send the code right now. Please try again in a few minutes.', {
      extensions: { code: 'OTP_DELIVERY_FAILED' },
    });
  }
  await logVerification({ ...log, outcome: 'SENT', test_mode: stubbed });
  return issued;
}

/** Spend the code and stamp the number as proved; the row comes back VERIFIED_BY_APP. */
export async function confirmNumberOtp(userId: string, field: ContactField, otp: string) {
  const spec = CONTACT[field];
  const { onFile, phone } = await provableNumber(userId, field);
  const log = { user_id: userId, type: field, vendor: spec.vendor, action: spec.verifyAction, detail_last4: phone.phone_number.slice(-4) };
  let challengeId: string;
  try {
    const challenge = await otpService.verifyLatest(spec.purpose, phone, otp);
    challengeId = String(challenge._id);
  } catch (error) {
    await logVerification({ ...log, outcome: 'WRONG_OTP', message: error instanceof Error ? error.message : '' });
    throw error;
  }
  // Bound to the account that asked: another session cannot spend this proof.
  await otpService.consume(challengeId, {
    purpose: spec.purpose,
    match: (c) => c.context.user_id === userId,
  });

  const stamp = field === 'PHONE' ? { 'auth.phone.is_verified': true } : { 'communication.whatsapp.verified_at': new Date() };
  const before = await UserModel.findById(userId).lean();
  // Only while the number is still the one the code went to: a number changed
  // while the code was in flight is a different number, and stays unproved.
  const after = await UserModel.findOneAndUpdate(
    { _id: userId, [spec.numberPath]: onFile.number, [spec.extensionPath]: onFile.extension },
    { $set: stamp },
    { new: true }
  );
  if (!after) throw conflict('Your number changed while the code was on its way. Send a new code.');
  await userAuditService.record({ userId, before, after });
  await logVerification({ ...log, outcome: 'MATCHED' });
  return contactRow(field, after.toObject() as ContactUser);
}
