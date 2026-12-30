import type { OtpAnswer, PasswordRecoveryChannel, SocialCredential } from '@duncit/utils';
import {
  RegisterDocument,
  LoginDocument,
  CompletePasswordResetDocument,
  LoginWithOtpDocument,
  RequestLoginOtpDocument,
  RequestSignupWhatsAppOtpDocument,
  VerifySignupWhatsAppOtpDocument,
  RequestPasswordResetCodeDocument,
  VerifyPasswordResetCodeDocument,
  SignupWithGoogleDocument,
  LinkGoogleAccountDocument,
  LoginWithGoogleDocument,
  SignupWithAppleDocument,
  LinkAppleAccountDocument,
  LoginWithAppleDocument,
  SocialSignupStatusDocument,
  SignupContactAvailabilityDocument,
} from '@/graphql/auth';
// The enum is not re-exported through the generated index, so it is imported
// from the module codegen writes it into — the surface is a server value, and
// spelling it as a bare string would not survive a rename of the enum.
import {
  PasswordResetChannel,
  PolicyAcceptanceSurface,
  SocialAuthProvider,
} from '@/generated/graphql/graphql';
import { graphqlRequest } from './graphql.client';
import { setAuthToken, clearAuthToken } from './auth-token';

/** What either signup door's age question answered. */
export interface SignupAge {
  /** YYYY-MM-DD, or blank — the birthday is optional (App Store 5.1.1). */
  dob: string;
  /** The "I confirm I'm 18 or older" tick. */
  ageConfirmed: boolean;
}

export interface SignupValues extends SignupAge {
  name: string;
  email: string;
  /** The WhatsApp number — digits only, without the dial code. Unique. */
  phoneNumber: string;
  /** The dial code the number belongs to, e.g. '+91'. */
  phoneExtension: string;
  /**
   * The tick box: write the number to the account's phone as well, or leave
   * the profile phone blank because the person's mobile is a different one.
   */
  whatsappIsMobile: boolean;
  password: string;
  /** A friend's code, checked by the server BEFORE the account is created. */
  referralCode?: string;
  /** Every policy ticked in the acceptance sheet. Re-verified by the server
   * before the account exists, so a refusal leaves nothing behind. */
  acceptedPolicyIds: string[];
  /** The signup opt-in box: marketing consent, off unless ticked. */
  marketingOptIn: boolean;
}

export interface LoginValues {
  /** Which of the two the password is proved against. Defaults to EMAIL. */
  channel?: 'EMAIL' | 'PHONE';
  email: string;
  phoneExtension?: string;
  phoneNumber?: string;
  password: string;
}

/** Normalised result used for post-auth navigation (token + survey gate). */
export interface AuthOutcome {
  token: string;
  surveyCompleted: boolean;
}

/** Split a single "Name" field into first/last; surname may be empty. */
export function splitName(name: string): { first_name: string; last_name?: string } {
  const [first, ...rest] = name.trim().split(/\s+/).filter(Boolean);
  return { first_name: first ?? '', last_name: rest.length ? rest.join(' ') : undefined };
}

/** YYYY-MM-DD -> the ISO instant the server persists. Built in UTC so the day
 * the user picked is the day that is stored, whatever the device timezone. */
export function dobToIso(dob: string): string {
  const [year, month, day] = dob.split('-').map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1)).toISOString();
}

/** The age as the signup mutations take it. A blank birthday is left OUT —
 * '' is not a date — and the tick goes with it either way. */
export function ageInput({ dob, ageConfirmed }: SignupAge) {
  return { ...(dob ? { dob: dobToIso(dob) } : {}), age_confirmed: ageConfirmed };
}

/**
 * The number's proof, or nothing. The number fields travel together: an account
 * made with an email address alone sends none of them.
 */
function numberInput(extension: string, number: string, alsoMobile: boolean, token: string | null) {
  if (!token) return {};
  return {
    phone_number: number.trim(),
    phone_extension: extension.trim(),
    whatsapp_is_mobile: alsoMobile,
    whatsapp_token: token,
  };
}

/**
 * Create the account. Joined with a number: the WhatsApp proof travels and no
 * password is asked. Joined with an address: email and password, no number.
 */
export async function register(
  values: SignupValues,
  whatsappToken: string | null,
): Promise<AuthOutcome> {
  const { first_name, last_name } = splitName(values.name);
  const email = values.email.trim().toLowerCase();
  const referralCode = (values.referralCode ?? '').trim().toUpperCase();
  const data = await graphqlRequest(RegisterDocument, {
    input: {
      first_name,
      last_name,
      ...(email ? { email } : {}),
      ...numberInput(
        values.phoneExtension,
        values.phoneNumber,
        values.whatsappIsMobile,
        whatsappToken,
      ),
      ...(values.password ? { password: values.password } : {}),
      ...ageInput(values),
      // Omitted rather than sent empty: the server treats a present-but-blank
      // code the same way, and an absent field says what happened more plainly.
      ...(referralCode ? { referral_code: referralCode } : {}),
      accepted_policy_ids: values.acceptedPolicyIds,
      accepted_policy_surface: PolicyAcceptanceSurface.App,
      marketing_opt_in: values.marketingOptIn,
    },
  });
  await setAuthToken(data.register.token);
  return {
    token: data.register.token,
    surveyCompleted: data.register.user.onboarding_survey_completed,
  };
}

export async function login(values: LoginValues): Promise<AuthOutcome> {
  /*
    Only the chosen channel travels. Sending a blank email alongside a phone
    number makes the server's per-channel validator argue with a box nobody
    filled in — the same reason toLookupInput exists for recovery.
  */
  const input =
    values.channel === 'PHONE'
      ? {
          channel: PasswordResetChannel.Phone,
          phone_extension: (values.phoneExtension ?? '').trim(),
          phone_number: (values.phoneNumber ?? '').trim(),
          password: values.password,
        }
      : {
          channel: PasswordResetChannel.Email,
          email: values.email.trim().toLowerCase(),
          password: values.password,
        };
  // A sign-in is safe to repeat, so a dropped connection gets one retry.
  const data = await graphqlRequest(LoginDocument, { input }, { retryOnNetworkError: true });
  await setAuthToken(data.login.token);
  return { token: data.login.token, surveyCompleted: data.login.user.onboarding_survey_completed };
}

/**
 * What identifies the account across all three recovery steps.
 *
 * One shape rather than one per step, because it is one answer: the destination
 * chosen on step one is what step two proves a code against. Mirrors mWeb's
 * `lookupOf` in usePasswordRecovery.
 */
export interface PasswordResetLookup {
  channel: PasswordRecoveryChannel;
  email?: string;
  phone_extension?: string;
  phone_number?: string;
}

/**
 * The shared channel as the generated enum member.
 *
 * Both are the strings 'EMAIL' and 'PHONE', but codegen emits a real TS enum
 * and a bare string is not assignable to one — the same reason
 * `PolicyAcceptanceSurface` is imported above rather than spelled out. Mapping
 * here keeps the enum out of every screen, which shares its channel type with
 * mWeb through @duncit/utils.
 */
const CHANNEL: Record<PasswordRecoveryChannel, PasswordResetChannel> = {
  EMAIL: PasswordResetChannel.Email,
  PHONE: PasswordResetChannel.Phone,
};

const toLookupInput = (lookup: Readonly<PasswordResetLookup>) => ({
  ...lookup,
  channel: CHANNEL[lookup.channel],
});

export interface PasswordResetRequestOutcome {
  registered: boolean;
  /**
   * Whether a medium actually carried the code. Distinct from `registered`: an
   * account can be found and its code still reach nobody, which is the one
   * outcome the code box must not be shown for.
   */
  sent: boolean;
  expiresInMinutes: number;
  /** The server's own answer, which the expiry and resend clocks read. */
  answer: OtpAnswer;
  /** Echoed back only while no medium could really carry the code. */
  testCode: string | null;
}

/**
 * Step one: send a reset code to the chosen channel.
 *
 * `registered` false means there is no account with these details (or one that
 * signs in with Google and has no password) — nothing was sent, and the screen
 * says so rather than leaving somebody waiting on an empty inbox.
 */
export async function requestPasswordResetCode(
  lookup: PasswordResetLookup,
): Promise<PasswordResetRequestOutcome> {
  const data = await graphqlRequest(RequestPasswordResetCodeDocument, {
    input: toLookupInput(lookup),
  });
  const result = data.requestPasswordResetCode;
  return {
    registered: result.registered,
    // Absent (an older server) reads as sent: a missing field must never be
    // what stops somebody signing in.
    sent: result.sent !== false,
    expiresInMinutes: result.expires_in_minutes,
    answer: result,
    testCode: result.test_code ?? null,
  };
}

/** Step two: prove the code. Returns the one-shot grant step three spends. */
export async function verifyPasswordResetCode(
  lookup: PasswordResetLookup,
  otp: string,
): Promise<string> {
  const data = await graphqlRequest(VerifyPasswordResetCodeDocument, {
    input: { ...toLookupInput(lookup), otp: otp.trim() },
  });
  return data.verifyPasswordResetCode.reset_token;
}

/** Step three: spend the grant and set the new password. */
export async function completePasswordReset(
  resetToken: string,
  newPassword: string,
): Promise<boolean> {
  const data = await graphqlRequest(CompletePasswordResetDocument, {
    input: { reset_token: resetToken, new_password: newPassword },
  });
  return data.completePasswordReset;
}

/**
 * Continue with OTP, step one: send a sign-in code to the chosen channel.
 * Same lookup, same outcome shape as the recovery request — a different door
 * behind it, which is the server's PURPOSE split, not the client's.
 */
export async function requestLoginOtp(
  lookup: PasswordResetLookup,
): Promise<PasswordResetRequestOutcome> {
  const data = await graphqlRequest(RequestLoginOtpDocument, { input: toLookupInput(lookup) });
  const result = data.requestLoginOtp;
  return {
    registered: result.registered,
    // Absent (an older server) reads as sent: a missing field must never be
    // what stops somebody signing in.
    sent: result.sent !== false,
    expiresInMinutes: result.expires_in_minutes,
    answer: result,
    testCode: result.test_code ?? null,
  };
}

/** Step two: a correct code signs in — the same outcome a password login has. */
export async function loginWithOtp(lookup: PasswordResetLookup, otp: string): Promise<AuthOutcome> {
  const data = await graphqlRequest(LoginWithOtpDocument, {
    input: { ...toLookupInput(lookup), otp: otp.trim() },
  });
  await setAuthToken(data.loginWithOtp.token);
  return {
    token: data.loginWithOtp.token,
    surveyCompleted: data.loginWithOtp.user.onboarding_survey_completed,
  };
}

/** The WhatsApp number a Google signup proved, and what it is written to. */
export interface ProvenNumber {
  extension: string;
  number: string;
  /** The tick box: also write this to the account's phone, or leave it blank. */
  alsoMobile: boolean;
  /** From verifySignupWhatsAppOtp. Spent here, once. */
  whatsappToken: string;
}

/** A Google or Apple signup's number fields, when a number was proved. */
const provenInput = (proven: ProvenNumber | null) =>
  proven
    ? numberInput(proven.extension, proven.number, proven.alsoMobile, proven.whatsappToken)
    : {};

/**
 * Google signup: account created server-side, land on survey.
 *
 * The accepted policies AND the proven number ride the same input as the
 * credential, because this mutation is new-account-only — so the acceptance
 * sheet and the code step both run BEFORE it is called, and there is no
 * post-signup step to bolt either onto.
 */
export async function signupWithGoogle(
  idToken: string,
  acceptedPolicyIds: string[],
  /** A number proved beside it, or null: Google already proved an address. */
  proven: ProvenNumber | null,
  /** The age tick — a Google credential carries no birthday. */
  age: SignupAge,
): Promise<AuthOutcome> {
  const data = await graphqlRequest(SignupWithGoogleDocument, {
    input: {
      id_token: idToken,
      ...provenInput(proven),
      ...ageInput(age),
      accepted_policy_ids: acceptedPolicyIds,
      accepted_policy_surface: PolicyAcceptanceSurface.App,
    },
  });
  await setAuthToken(data.signupWithGoogle.token);
  return {
    token: data.signupWithGoogle.token,
    surveyCompleted: data.signupWithGoogle.user.onboarding_survey_completed,
  };
}

/**
 * Is the person behind this provider credential already on Duncit? Asked by
 * the signup screen before the policy sheet; writes nothing and signs nobody in.
 */
export async function socialSignupStatus(
  credential: SocialCredential,
): Promise<{ exists: boolean; email: string }> {
  const data = await graphqlRequest(SocialSignupStatusDocument, {
    input: {
      provider:
        credential.provider === 'APPLE' ? SocialAuthProvider.Apple : SocialAuthProvider.Google,
      id_token: credential.idToken,
    },
  });
  return data.socialSignupStatus;
}

/** Token-only Google login for existing accounts (mirrors mWeb LOGIN_GOOGLE). */
export async function loginWithGoogle(idToken: string): Promise<AuthOutcome> {
  const data = await graphqlRequest(
    LoginWithGoogleDocument,
    { input: { id_token: idToken } },
    { retryOnNetworkError: true },
  );
  await setAuthToken(data.loginWithGoogle.token);
  return {
    token: data.loginWithGoogle.token,
    surveyCompleted: data.loginWithGoogle.user.onboarding_survey_completed,
  };
}

/**
 * The "allow" half of the login consent step: grants Google sign-in to an
 * existing email/password account and returns the same session a login would
 * have. Sent with the SAME id_token loginWithGoogle just refused. mWeb twin.
 */
export async function linkGoogleAccount(idToken: string): Promise<AuthOutcome> {
  const data = await graphqlRequest(LinkGoogleAccountDocument, { input: { id_token: idToken } });
  await setAuthToken(data.linkGoogleAccount.token);
  return {
    token: data.linkGoogleAccount.token,
    surveyCompleted: data.linkGoogleAccount.user.onboarding_survey_completed,
  };
}

/**
 * Apple signup — the Google door's twin, plus the name: Apple never puts it in
 * its token, so it is the one Apple shared on its first authorisation, or the
 * one the details step asked.
 */
export async function signupWithApple(
  idToken: string,
  name: string,
  acceptedPolicyIds: string[],
  proven: ProvenNumber | null,
  /** The age tick — Apple carries no birthday. */
  age: SignupAge,
): Promise<AuthOutcome> {
  const data = await graphqlRequest(SignupWithAppleDocument, {
    input: {
      id_token: idToken,
      ...splitName(name),
      ...provenInput(proven),
      ...ageInput(age),
      accepted_policy_ids: acceptedPolicyIds,
      accepted_policy_surface: PolicyAcceptanceSurface.App,
    },
  });
  await setAuthToken(data.signupWithApple.token);
  return {
    token: data.signupWithApple.token,
    surveyCompleted: data.signupWithApple.user.onboarding_survey_completed,
  };
}

/** Token-only Apple login for existing accounts (mirrors mWeb LOGIN_APPLE). */
export async function loginWithApple(idToken: string): Promise<AuthOutcome> {
  const data = await graphqlRequest(
    LoginWithAppleDocument,
    { input: { id_token: idToken } },
    { retryOnNetworkError: true },
  );
  await setAuthToken(data.loginWithApple.token);
  return {
    token: data.loginWithApple.token,
    surveyCompleted: data.loginWithApple.user.onboarding_survey_completed,
  };
}

/** The Apple half of the login consent step. mWeb twin. */
export async function linkAppleAccount(idToken: string): Promise<AuthOutcome> {
  const data = await graphqlRequest(LinkAppleAccountDocument, { input: { id_token: idToken } });
  await setAuthToken(data.linkAppleAccount.token);
  return {
    token: data.linkAppleAccount.token,
    surveyCompleted: data.linkAppleAccount.user.onboarding_survey_completed,
  };
}

export async function logout(): Promise<void> {
  await clearAuthToken();
}

/**
 * Signup step four: send the code that proves the WhatsApp number.
 *
 * Public — there is no account yet, and whether there ever is one is what this
 * step decides. The email travels with it so "already in use" is answered here
 * rather than after a code has been typed. Returns the development code while
 * no transport can carry a real one.
 */
export async function requestSignupWhatsAppOtp(
  extension: string,
  number: string,
  email?: string,
): Promise<{ testCode: string | null; answer: OtpAnswer }> {
  const data = await graphqlRequest(RequestSignupWhatsAppOtpDocument, {
    ext: extension.trim(),
    num: number.trim(),
    email: email?.trim().toLowerCase() ?? null,
  });
  const answer = data.requestSignupWhatsAppOtp;
  return { testCode: answer.dev_otp ?? null, answer };
}

/**
 * Prove the number and receive the one-shot token that creates the account.
 *
 * A wrong code throws, exactly as the server refused it. Nothing is written
 * here: the token is spent by `register` or `signupWithGoogle`.
 */
export async function verifySignupWhatsAppOtp(
  extension: string,
  number: string,
  otp: string,
): Promise<string> {
  const data = await graphqlRequest(VerifySignupWhatsAppOtpDocument, {
    ext: extension.trim(),
    num: number.trim(),
    otp: otp.trim(),
  });
  return data.verifySignupWhatsAppOtp.whatsapp_token;
}

/** The one box's value, read as an address or as a number with its dial code. */
export interface ContactLookup {
  channel: PasswordRecoveryChannel;
  email: string;
  phoneExtension: string;
  phoneNumber: string;
}

/**
 * Whether nobody on Duncit holds this address or number yet. Asked by the login
 * box before it decides what comes next; public, and writes nothing.
 */
export async function isContactFree(contact: Readonly<ContactLookup>): Promise<boolean> {
  const byEmail = contact.channel === 'EMAIL';
  const data = await graphqlRequest(
    SignupContactAvailabilityDocument,
    byEmail ? { email: contact.email } : { ext: contact.phoneExtension, num: contact.phoneNumber },
  );
  const answer = data.signupContactAvailability;
  return (byEmail ? answer.email_available : answer.phone_available) === true;
}
