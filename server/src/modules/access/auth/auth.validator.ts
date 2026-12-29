import { z } from 'zod';
import { phoneRegex, extRegex, personNameRegex } from '@modules/access/user/user.validator';
import {
  bool,
  date,
  email,
  filled,
  matches,
  maxLen,
  minLen,
  notAfter,
  obj,
  shape,
  str,
} from '@utils/zod-fields';

/** The latest date of birth a signup accepts — fixed when the server boots. */
const BOOTED_AT = new Date();

const CHANNELS = ['EMAIL', 'PHONE'] as const;

const otpCode = (message: string) => str(z.string().check(matches(/^\d{6}$/, message), filled()), { required: true });
const password = () => str(z.string().check(minLen(8), maxLen(100), filled()), { required: true });
const optionalText = () => str(z.string().optional());
const whatsappToken = () => str(z.string().check(minLen(10), maxLen(200), filled()), { required: true });
const phoneNumber = () => str(z.string().check(matches(phoneRegex, 'Invalid phone'), filled()), { required: true });
const phoneExtension = () =>
  str(z.string().check(matches(extRegex, 'Invalid extension'), filled()), { required: true });
const portalKey = () => str(z.string().check(maxLen(64)).optional());
const requiredEmail = () => str(z.string().check(email(), filled()), { required: true });
// Optional at signup (App Store 5.1.1): the "I confirm I'm 18 or older" tick
// stands in for it, and the resolver gates whichever of the two arrived.
const dateOfBirth = () =>
  date(z.date().check(notAfter(BOOTED_AT, 'DOB must be in the past')).nullish());

const registerNames = {
  // Names are shape-checked, not just length-checked: the single "Name" box is
  // split on whitespace, so anything the client let through became a surname.
  first_name: str(
    z.string().check(minLen(1), maxLen(60), matches(personNameRegex, 'Invalid first name'), filled()),
    { required: true }
  ),
  // last_name is optional: the simplified signup collects a single "Name" that
  // may be a single word, so the surname can be empty.
  last_name: str(
    z
      .string()
      .check(
        minLen(1),
        maxLen(60),
        matches(personNameRegex, { message: 'Invalid last name', excludeEmptyString: true })
      )
      .optional()
  ),
};

/** Any part of a number was sent, so the whole proved number is owed. */
const phoneSent = (parent: Record<string, unknown>) =>
  !!(parent.phone_number || parent.phone_extension || parent.whatsapp_token);

const withPhone = (schema: z.ZodType) => (parent: Record<string, unknown>) =>
  phoneSent(parent) ? schema : undefined;

const withoutPhone = (schema: z.ZodType) => (parent: Record<string, unknown>) =>
  phoneSent(parent) ? undefined : schema;

/*
  An account is opened through one of two doors: an email with a password, or a
  WhatsApp number that answered a code. Older builds send both at once, which
  passes both sets of rules.
*/
export const registerSchema = obj(
  shape(
    {
      ...registerNames,
      email: str(z.string().check(email()).optional()),
      phone_number: optionalText(),
      phone_extension: optionalText(),
      // The number is the WhatsApp one; this says whether it is the mobile number
      // too. Defaulted rather than required, so every shipped build that predates
      // the tick box keeps writing the phone exactly as it always did.
      whatsapp_is_mobile: bool(z.boolean(), { default: true }),
      // The proof that the number answered, minted by verifySignupWhatsAppOtp: a
      // number nobody has answered on is never recorded.
      whatsapp_token: optionalText(),
      password: str(z.string().check(minLen(8), maxLen(100)).optional()),
      dob: dateOfBirth(),
      city: optionalText(),
      zone: optionalText(),
    },
    {
      when: {
        email: withoutPhone(requiredEmail()),
        password: withoutPhone(password()),
        phone_number: withPhone(phoneNumber()),
        phone_extension: withPhone(phoneExtension()),
        whatsapp_token: withPhone(whatsappToken()),
      },
    }
  )
);

/** Either half of the phone was typed, so the pair must be a real number. */
const phoneTyped = (parent: Record<string, unknown>) => !!(parent.phone_number || parent.phone_extension);

/**
 * Support › Chat with Us › Create user account: an agent opens a member account
 * on a caller's behalf with exactly what that dialog collects — the signup
 * form's name and email rules, its password policy for the temporary password
 * the agent passes on, and an OPTIONAL phone. Nobody answered a WhatsApp code
 * and no birthday was asked, so neither is demanded here and the account
 * records neither as verified; the uniqueness rules are the service's.
 */
export const supportCreateUserSchema = obj(
  shape(
    {
      ...registerNames,
      email: requiredEmail(),
      phone_extension: optionalText(),
      phone_number: optionalText(),
      password: password(),
    },
    {
      when: {
        phone_extension: (p) => (phoneTyped(p) ? phoneExtension() : undefined),
        phone_number: (p) => (phoneTyped(p) ? phoneNumber() : undefined),
      },
    }
  )
);

/*
  Forgotten-password recovery, in three steps.

  The destination is validated per channel rather than "whatever was sent": a
  PHONE request with only an email would otherwise reach the OTP service, which
  would refuse it there with a message about a country code nobody was asked
  for. `when` is what keeps one input honest about two shapes.
*/
const passwordResetLookupShape = {
  channel: str(z.enum(CHANNELS), { oneOf: CHANNELS, required: true }),
  email: optionalText(),
  phone_extension: optionalText(),
  phone_number: optionalText(),
};

const byChannel = (channel: (typeof CHANNELS)[number], schema: z.ZodType) => (parent: Record<string, unknown>) =>
  parent.channel === channel ? schema : undefined;

const lookupWhen = {
  email: byChannel('EMAIL', requiredEmail()),
  phone_extension: byChannel('PHONE', phoneExtension()),
  phone_number: byChannel('PHONE', phoneNumber()),
};

export const loginSchema = obj(
  shape(
    {
      // The SAME per-channel destination rules the recovery and OTP doors validate,
      // spelled once above and spread here (rule 34): what counts as a phone number
      // cannot be allowed to differ between the door you sign in through and the
      // door you recover through. `channel` defaults to EMAIL so every client that
      // predates the phone option keeps working untouched.
      ...passwordResetLookupShape,
      // Overrides the spread's REQUIRED channel. Recovery has always sent one;
      // this door has not, and every portal and shipped app build still posts a
      // bare { email, password } — defaulting keeps all of them working, and the
      // per-channel rules above then read EMAIL and require the address exactly as
      // they did before.
      channel: str(z.enum(CHANNELS), { oneOf: CHANNELS, default: 'EMAIL' }),
      password: str(z.string().check(minLen(8), filled()), { required: true }),
      // Which portal the login request comes from (appConfig.key). Optional —
      // consumer apps omit it; consoles send it so access can be enforced.
      portal_key: portalKey(),
    },
    { when: lookupWhen }
  )
);

export const requestPasswordResetSchema = obj(shape({ email: requiredEmail() }));

export const passwordResetLookupSchema = obj(shape(passwordResetLookupShape, { when: lookupWhen }));

export const verifyPasswordResetCodeSchema = obj(
  shape({ ...passwordResetLookupShape, otp: otpCode('Enter the 6 digit code') }, { when: lookupWhen })
);

/*
  Continue with OTP. The lookup rules are the recovery request's — one shape,
  validated per channel — so the two doors cannot drift on what a phone number
  is. Aliased rather than re-declared (rule 34).
*/
export const requestLoginOtpSchema = passwordResetLookupSchema;
export const loginWithOtpSchema = verifyPasswordResetCodeSchema;

export const completePasswordResetSchema = obj(
  shape({
    reset_token: str(z.string().check(minLen(10), maxLen(200), filled()), { required: true }),
    // The application's password policy, in the one place every door reads it.
    new_password: password(),
  })
);

export const requestPortalLoginOtpSchema = obj(shape({ email: requiredEmail(), portal_key: portalKey() }));

export const portalLoginOtpSchema = obj(
  shape({ email: requiredEmail(), otp: otpCode('Enter the 6 digit code'), portal_key: portalKey() })
);

export const resetPasswordSchema = obj(
  shape({ email: requiredEmail(), otp: otpCode('Enter the 6 digit OTP'), new_password: password() })
);

// Change password. Step 1 verifies the current password and emails an OTP;
// step 2 confirms the OTP + sets the new one.
//
// current_password is optional here because a Google-signup account has no
// password to prove — the service is the only thing that can see whether a
// hash exists, so it decides whether one was required.
export const requestPasswordChangeSchema = obj(
  shape({ current_password: str(z.string().check(minLen(8), maxLen(100)).nullable().optional()) })
);

export const changePasswordSchema = obj(
  shape({ otp: otpCode('Enter the 6 digit OTP'), new_password: password() })
);

const googleSignupFields = {
  id_token: str(z.string().check(minLen(20), filled()), { required: true }),
  /*
    The provider already proved an address, which is one way to reach the
    account, so a number is optional. Any part of one sent is held to the email
    form's rule: the whole number, with the proof that it answered.
  */
  phone_number: optionalText(),
  phone_extension: optionalText(),
  whatsapp_is_mobile: bool(z.boolean(), { default: true }),
  whatsapp_token: optionalText(),
  // Google proves no birthday either — optional here exactly as on the email
  // door's registerSchema, the age tick standing in for it.
  dob: dateOfBirth(),
  city: optionalText(),
  zone: optionalText(),
};

const socialPhoneRules = {
  phone_number: withPhone(phoneNumber()),
  phone_extension: withPhone(phoneExtension()),
  whatsapp_token: withPhone(whatsappToken()),
};

export const googleSignupSchema = obj(shape(googleSignupFields, { when: socialPhoneRules }));

/**
 * The Apple door: everything the Google door asks, plus the name. Apple never
 * puts a name in its token — the client is handed it once, on the first
 * authorisation, and sends it here (or asks for it when Apple had already
 * shared it before) — so the first name is as required as it is on the email
 * form, with the email form's own rules.
 */
export const appleSignupSchema = obj(
  shape({ ...registerNames, ...googleSignupFields }, { when: socialPhoneRules })
);

/**
 * An authenticator code (six digits) or a recovery code (`ABCD-EFGH`). Only the
 * length is checked here — which of the two it is, the service decides.
 */
const twoFactorCode = () => str(z.string().check(minLen(6), maxLen(20), filled()), { required: true });

export const twoFactorCodeSchema = obj(shape({ code: twoFactorCode() }));

export const twoFactorLoginSchema = obj(
  shape({
    challenge_token: str(z.string().check(minLen(10), maxLen(2000), filled()), { required: true }),
    code: twoFactorCode(),
  })
);

export type RegisterDTO = z.infer<typeof registerSchema>;
export type SupportCreateUserDTO = z.infer<typeof supportCreateUserSchema>;
export type LoginDTO = z.infer<typeof loginSchema>;
export type RequestPasswordResetDTO = z.infer<typeof requestPasswordResetSchema>;
export type PasswordResetLookupDTO = z.infer<typeof passwordResetLookupSchema>;
export type VerifyPasswordResetCodeDTO = z.infer<typeof verifyPasswordResetCodeSchema>;
export type CompletePasswordResetDTO = z.infer<typeof completePasswordResetSchema>;
export type LoginWithOtpDTO = z.infer<typeof loginWithOtpSchema>;
export type ResetPasswordDTO = z.infer<typeof resetPasswordSchema>;
export type RequestPasswordChangeDTO = z.infer<typeof requestPasswordChangeSchema>;
export type ChangePasswordDTO = z.infer<typeof changePasswordSchema>;
export type GoogleSignupDTO = z.infer<typeof googleSignupSchema>;
export type AppleSignupDTO = z.infer<typeof appleSignupSchema>;
