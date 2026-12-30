import { GraphQLError } from 'graphql';
import { Types } from 'mongoose';
import { UserModel } from '@modules/access/user/user.model';
import { numberHeldElsewhere } from '@modules/access/user/number-owner';
import { userAuditService } from '@modules/access/userAudit/userAudit.service';
import { acceptAccountCode, sendAccountCode } from '@modules/access/user/account-code';
import {
  anyDelivered,
  deliberatelyStubbed,
  normalizePhone,
  otpService,
} from '@modules/platform/otp/otp.service';
import { logs } from '@observability/log';
import type { OtpMedium, OtpPurpose } from '@modules/platform/otp/otp.model';
import { isFeatureEnabled, PHONE_OTP_FLAG } from '@modules/platform/settings/featureFlag.gate';
import { alertContactChanged } from './contactChange.alert';

/** Which number on the account is moving. */
export type ContactPhoneField = 'PHONE' | 'WHATSAPP';

/**
 * Everything that differs between the two numbers, in one place.
 *
 * Each number is proved over the channel it IS: the contact number by an SMS
 * (MSG91), the WhatsApp number by a WhatsApp message (AiSensy). Sending both
 * would put two different codes on one handset — MSG91 makes its own — and a
 * WhatsApp message proves nothing about a number's SMS reach, or the reverse.
 */
const PHONE_FIELDS: Record<
  ContactPhoneField,
  { purpose: OtpPurpose; numberPath: string; extensionPath: string; mediums: readonly OtpMedium[] }
> = {
  PHONE: {
    purpose: 'PHONE_CHANGE',
    numberPath: 'auth.phone.number',
    extensionPath: 'auth.phone.extension',
    mediums: ['SMS'],
  },
  WHATSAPP: {
    purpose: 'WHATSAPP_CHANGE',
    numberPath: 'communication.whatsapp.number',
    extensionPath: 'communication.whatsapp.extension',
    mediums: ['WHATSAPP'],
  },
};

const badInput = (message: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });

const conflict = (message: string) =>
  new GraphQLError(message, { extensions: { code: 'CONFLICT' } });

const loadUser = async (user_id: string) => {
  const user = await UserModel.findById(user_id);
  if (!user) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
  return user;
};

/** What each number is called when somebody else already holds it. */
const TAKEN_MESSAGE: Record<ContactPhoneField, string> = {
  PHONE: 'That phone number is already registered to another account',
  WHATSAPP: 'That WhatsApp number is already linked to another account',
};

/**
 * Refuse a number that already reaches another account.
 *
 * BOTH numbers carry this rule, and each is checked against BOTH fields. A
 * WhatsApp number is not merely a way to message somebody: it signs them in —
 * `accountFor` resolves an account from either field, which is what lets the
 * password-by-phone, Continue-with-OTP and recovery doors work on a number
 * that was only ever given as a WhatsApp one. Sharing it would leave those
 * three doors picking between two accounts, so it is refused here, before a
 * code is sent to a number the caller may not hold.
 *
 * `auth.phone` has a unique index that would refuse its half anyway — saying so
 * plainly beats an E11000 — and the WhatsApp side has no index at all, so this
 * check is the only thing standing there.
 */
async function assertNumberFree(
  user_id: string,
  field: ContactPhoneField,
  extension: string,
  number: string
) {
  if (await numberHeldElsewhere(extension, number, user_id)) {
    throw conflict(TAKEN_MESSAGE[field]);
  }
}

/**
 * Store a number on the account, and log the change like every other edit.
 *
 * Both doors onto a number land here — the code-proved one and the contact
 * number's direct save — so what a number change actually WRITES is stated
 * once (rule 34). The verification stamp is the whole difference between them:
 * a code came back and proved the number, or nothing did and the account holds
 * a number nobody has answered on yet.
 */
async function applyNumber(
  user_id: string,
  field: ContactPhoneField,
  phone: { phone_extension: string; phone_number: string },
  verified_at: Date | null
) {
  const spec = PHONE_FIELDS[field];
  const set: Record<string, unknown> = {
    [spec.numberPath]: phone.phone_number,
    [spec.extensionPath]: phone.phone_extension,
  };
  if (field === 'PHONE') set['auth.phone.is_verified'] = verified_at !== null;
  else set['communication.whatsapp.verified_at'] = verified_at;

  const before = await UserModel.findById(user_id).lean();
  const after = await UserModel.findByIdAndUpdate(user_id, { $set: set }, { new: true }).catch(
    (e: any) => {
      // The unique phone index is the final authority, and it can still fire
      // between the free-number check above and this write.
      if (e?.code === 11000) throw conflict(TAKEN_MESSAGE[field]);
      throw e;
    }
  );
  if (!after) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
  await userAuditService.record({ userId: user_id, before, after });
  await alertContactChanged(before, after, field);
  return after;
}

/**
 * Changing the address or numbers Duncit reaches somebody on.
 *
 * The email address and the WhatsApp number are proved by a one-time code sent
 * to the NEW value. That direction is the whole point: a code sent to the value
 * being replaced only shows the person still holds the old one, which they are
 * about to give up anyway, and says nothing about whether the new one is theirs
 * or a typo.
 *
 * The contact number follows the `phone_otp_verification` flag: on, it is
 * proved by an SMS code like the other two; off, it is saved as typed and
 * stored unverified. `setPhoneNumber` says why.
 *
 * The codes themselves are not implemented here: they are issued and checked by
 * the shared `otpService`, which owns expiry, the attempt limit and single use. This file only knows what a verified value MEANS
 * — which field it lands in, and what else stops being true once it moves.
 */
export const contactChangeService = {
  /** Send a code to the number this account wants to start using. */
  async requestPhoneOtp(
    user_id: string,
    field: ContactPhoneField,
    extension: string,
    number: string
  ) {
    const spec = PHONE_FIELDS[field];
    const phone = normalizePhone(extension, number);
    const user = await loadUser(user_id);
    await assertNumberFree(user_id, field, phone.phone_extension, phone.phone_number);
    const issued = await otpService.request({
      purpose: spec.purpose,
      // The medium is an argument, never a second code path (rule 41).
      mediums: spec.mediums,
      phone_extension: phone.phone_extension,
      phone_number: phone.phone_number,
      recipient_name: user.profile?.first_name ?? '',
      context: { field, user_id },
      requested_by: user_id,
    });
    // A provider that IS configured and did not deliver is an outage. Said here,
    // rather than moving the person to a code box nothing will ever fill.
    if (!anyDelivered(issued.deliveries) && !deliberatelyStubbed(issued.deliveries)) {
      logs.server.warn('contactChange', 'requestPhoneOtp', {
        msg: 'the change code did not go out',
        field,
        reason: issued.deliveries.find((d) => d.reason)?.reason ?? '',
        // Never the full number.
        phone_suffix: phone.phone_number.slice(-4),
      });
      throw new GraphQLError('We could not send the code right now. Please try again in a few minutes.', {
        extensions: { code: 'OTP_DELIVERY_FAILED' },
      });
    }
    return issued;
  },

  /** Spend the code and store the number it proved. */
  async confirmPhoneChange(
    user_id: string,
    field: ContactPhoneField,
    extension: string,
    number: string,
    otp: string
  ) {
    const spec = PHONE_FIELDS[field];
    const phone = normalizePhone(extension, number);
    // Re-checked after the code as well as before it: the number may have been
    // claimed by somebody else while this code was in flight.
    await assertNumberFree(user_id, field, phone.phone_extension, phone.phone_number);
    const challenge = await otpService.verifyLatest(spec.purpose, phone, otp);
    // Bound to the account that asked. Without this, one person's verified code
    // for a number could be replayed by another session to claim that number.
    await otpService.consume(String(challenge._id), {
      purpose: spec.purpose,
      match: (c) => String((c.context as any)?.user_id ?? '') === String(user_id),
    });

    // The code that just landed proved this number, so it is stored verified.
    return applyNumber(user_id, field, phone, new Date());
  },

  /**
   * Store the contact number as typed, with no code behind it.
   *
   * The contact number is the detail people correct most often — a digit
   * mistyped at signup, a number that moved networks — and a code step on
   * every correction was turning a one-line fix into a wait. It is therefore
   * saved straight, and saved UNVERIFIED: nothing has answered on it, and
   * `auth.phone.is_verified` is the flag that has to keep saying so.
   *
   * The one rule that does NOT relax is whose number it is. A number already
   * reaching another account is still refused, because a number is how
   * somebody signs in and two accounts may not share one.
   *
   * While `phone_otp_verification` is on this door is shut: the number is then
   * only ever stored proved, and a direct save would be the way around the code.
   */
  async setPhoneNumber(user_id: string, extension: string, number: string) {
    if (await isFeatureEnabled(PHONE_OTP_FLAG)) {
      throw badInput('Verify your new phone number with the code we text you to save it');
    }
    const phone = normalizePhone(extension, number);
    await assertNumberFree(user_id, 'PHONE', phone.phone_extension, phone.phone_number);
    return applyNumber(user_id, 'PHONE', phone, null);
  },

  /** Email a code to the address this account wants to start using. */
  async requestEmailOtp(user_id: string, email: string) {
    const next = String(email ?? '').trim().toLowerCase();
    if (!next) throw badInput('Enter the new email address');
    const user = await loadUser(user_id);
    if (next === String(user.auth?.email ?? '').toLowerCase()) {
      throw badInput('That is already your email address');
    }
    const taken = await UserModel.exists({
      _id: { $ne: new Types.ObjectId(user_id) },
      'auth.email': next,
    });
    if (taken) throw conflict('That email address is already in use');
    // Sent to the NEW address, which is the only thing this code can prove. Found by
    // the ACCOUNT, not the address: the waits then hold however many different
    // addresses one account names, so it cannot fill other people's inboxes.
    return sendAccountCode({
      purpose: 'EMAIL_CHANGE',
      user_id,
      email: next,
      first_name: user.profile?.first_name,
      scope: user_id,
    });
  },

  /** Spend the emailed code and store the address it proved. */
  async confirmEmailChange(user_id: string, email: string, otp: string) {
    const next = String(email ?? '').trim().toLowerCase();
    const code = String(otp ?? '').trim();
    const user = await loadUser(user_id);
    const accepted = await acceptAccountCode({
      purpose: 'EMAIL_CHANGE',
      user_id,
      code,
      target: { email: next, scope: user_id },
      legacy: { 'auth.email_change_pending': next },
    });
    // The address is pinned to the code. Without this, a code sent to one address
    // could be typed in alongside a different one and move the account there.
    if (accepted.email !== next) throw badInput('That code was sent to a different address');

    // Re-checked after the code, not only before it: the address may have been
    // claimed by somebody else while the code was in flight.
    const taken = await UserModel.exists({
      _id: { $ne: user._id },
      'auth.email': next,
    });
    if (taken) throw conflict('That email address is already in use');

    await accepted.spend();

    const before = await UserModel.findById(user_id).lean();
    const after = await UserModel.findByIdAndUpdate(
      user_id,
      {
        // Verified, because the code went to this address and came back.
        $set: { 'auth.email': next, 'auth.is_email_verified': true },
        $unset: { 'auth.email_change_pending': '' },
      },
      { new: true }
    ).catch((e: any) => {
      if (e?.code === 11000) throw conflict('That email address is already in use');
      throw e;
    });
    if (!after) throw new GraphQLError('User not found', { extensions: { code: 'NOT_FOUND' } });
    await userAuditService.record({ userId: user_id, before, after });
    await alertContactChanged(before, after, 'EMAIL');
    return after;
  },
};
