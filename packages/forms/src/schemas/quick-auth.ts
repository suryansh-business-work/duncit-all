/**
 * Login and signup on one screen — the contract mWeb, the native app and the
 * studio apps validate against.
 *
 * One box takes a mobile number or an email address. What was typed decides what
 * happens next: a number is answered with a WhatsApp code, an address with a
 * password. That decision is made here once, so no surface can read the same
 * value two ways.
 */
import { z } from 'zod';
import {
  DIAL_CODE,
  EMAIL,
  PERSON_NAME,
  PHONE_INTL,
  PHONE_TYPING,
  REFERRAL_CODE,
  toDigits,
} from '@duncit/regex';
import { DEFAULT_MIN_ACCOUNT_AGE_YEARS } from '@duncit/datetime';

import type { Translate } from './translate';

/** The dial code a number is read against until another one is picked. */
export const DEFAULT_DIAL_CODE = '+91';

/** The longest address RFC 5321 allows, and what the server stores. */
const EMAIL_MAX = 254;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 128;

export type ContactKind = 'EMPTY' | 'PHONE' | 'EMAIL';

export interface ContactIdentifier {
  kind: ContactKind;
  /** Trimmed and lower-cased, as `auth.email` is stored. Empty unless EMAIL. */
  email: string;
  /** National digits, without the dial code. Empty unless PHONE. */
  phoneNumber: string;
  /** A number typed with a different country code from the one picked. */
  otherDialCode: boolean;
}

const NOTHING: ContactIdentifier = {
  kind: 'EMPTY',
  email: '',
  phoneNumber: '',
  otherDialCode: false,
};

/**
 * What the one box holds. Digits and the characters numbers are written with
 * are a phone; the first letter or "@" makes it an address.
 */
export function readContactIdentifier(
  value: string,
  dialCode: string = DEFAULT_DIAL_CODE,
): ContactIdentifier {
  const typed = String(value ?? '').trim();
  if (!typed) return NOTHING;
  if (!PHONE_TYPING.test(typed)) {
    return { ...NOTHING, kind: 'EMAIL', email: typed.toLowerCase() };
  }
  const digits = toDigits(typed);
  if (!typed.startsWith('+')) return { ...NOTHING, kind: 'PHONE', phoneNumber: digits };
  // Autofill and paste often bring the dial code with them.
  const dial = toDigits(dialCode);
  if (digits.startsWith(dial)) {
    return { ...NOTHING, kind: 'PHONE', phoneNumber: digits.slice(dial.length) };
  }
  return { ...NOTHING, kind: 'PHONE', phoneNumber: digits, otherDialCode: true };
}

/** A person's name as typed in one box, split the way the account stores it. */
export function splitName(name: string): { first: string; last: string } {
  const [first = '', ...rest] = String(name ?? '')
    .trim()
    .split(/\s+/);
  return { first, last: rest.join(' ') };
}

/** Why the box's value cannot be used, or null when it can. */
function identifierProblem(t: Translate, value: string, dialCode: string): string | null {
  const contact = readContactIdentifier(value, dialCode);
  if (contact.kind === 'EMPTY') return t('mweb.auth.validation.identifierRequired');
  if (contact.kind === 'EMAIL') {
    const usable = EMAIL.test(contact.email) && contact.email.length <= EMAIL_MAX;
    return usable ? null : t('mweb.auth.validation.identifierInvalid');
  }
  if (contact.otherDialCode) return t('mweb.auth.validation.dialMismatch');
  return PHONE_INTL.test(contact.phoneNumber) ? null : t('mweb.signup.validation.phoneInvalid');
}

const dialRule = (t: Translate) =>
  z.string().trim().regex(DIAL_CODE, t('mweb.signup.validation.codeInvalid'));

/** Step one of login: the box, and the dial code a number in it belongs to. */
export function makeIdentifierSchema(t: Translate) {
  return z
    .object({ identifier: z.string(), phoneExtension: dialRule(t) })
    .superRefine((values, ctx) => {
      const problem = identifierProblem(t, values.identifier, values.phoneExtension);
      if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['identifier'] });
    });
}

export type IdentifierValues = z.infer<ReturnType<typeof makeIdentifierSchema>>;

export const identifierDefaults: IdentifierValues = {
  identifier: '',
  phoneExtension: DEFAULT_DIAL_CODE,
};

/** Step two of login, for an address. */
export function makeLoginPasswordSchema(t: Translate) {
  return z.object({
    password: z.string().min(PASSWORD_MIN, t('mweb.auth.validation.passwordMin')),
  });
}

export type LoginPasswordValues = z.infer<ReturnType<typeof makeLoginPasswordSchema>>;

export const loginPasswordDefaults: LoginPasswordValues = { password: '' };

function nameRule(t: Translate) {
  return z
    .string()
    .trim()
    .min(1, t('mweb.signup.validation.nameRequired'))
    .min(2, t('mweb.signup.validation.nameMin'))
    .max(80, t('mweb.signup.validation.nameTooLong'))
    .regex(PERSON_NAME, t('mweb.signup.validation.namePattern'));
}

/** The one tick (age and policies together) and the optional referral code. */
function consentShape(t: Translate, minAge: number) {
  return {
    consent: z
      .boolean()
      .refine((v) => v, t('mweb.signup.validation.consentRequired', { vars: { years: minAge } })),
    referralCode: z
      .string()
      .trim()
      .refine(
        (v) => v === '' || REFERRAL_CODE.test(v.toUpperCase()),
        t('mweb.referral.validation.codePattern'),
      ),
  };
}

/**
 * Joining with the form. A password is asked only of an address: a number proves
 * itself with the WhatsApp code every time.
 */
export function makeQuickSignupSchema(t: Translate, minAge: number = DEFAULT_MIN_ACCOUNT_AGE_YEARS) {
  return z
    .object({
      name: nameRule(t),
      identifier: z.string(),
      phoneExtension: dialRule(t),
      password: z.string().max(PASSWORD_MAX, t('mweb.auth.validation.passwordTooLong')),
      ...consentShape(t, minAge),
    })
    .superRefine((values, ctx) => {
      const problem = identifierProblem(t, values.identifier, values.phoneExtension);
      if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['identifier'] });
      const needsPassword =
        readContactIdentifier(values.identifier, values.phoneExtension).kind === 'EMAIL';
      if (needsPassword && values.password.length < PASSWORD_MIN) {
        ctx.addIssue({
          code: 'custom',
          message: t('mweb.auth.validation.passwordMin'),
          path: ['password'],
        });
      }
    });
}

export type QuickSignupValues = z.infer<ReturnType<typeof makeQuickSignupSchema>>;

export const quickSignupDefaults: QuickSignupValues = {
  name: '',
  identifier: '',
  phoneExtension: DEFAULT_DIAL_CODE,
  password: '',
  // Unticked: the person has to say it themselves.
  consent: false,
  referralCode: '',
};

/** Joining with Google or Apple: the provider proved the address already. */
export function makeSocialSignupSchema(t: Translate, minAge: number = DEFAULT_MIN_ACCOUNT_AGE_YEARS) {
  return z.object({ name: nameRule(t), ...consentShape(t, minAge) });
}

export type SocialSignupValues = z.infer<ReturnType<typeof makeSocialSignupSchema>>;

export const socialSignupDefaults: SocialSignupValues = {
  name: '',
  consent: false,
  referralCode: '',
};
