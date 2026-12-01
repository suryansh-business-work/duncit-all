import { z } from 'zod';
import { DIGITS, isEmail } from '@duncit/regex';
import type { SimulatorAccountRotateInput } from '@duncit/gql-types';
import { hasSignInDetails } from '../labels';

/** What signs an account in: typed here, sealed on the server, and never shown to anybody again. */

const DETAILS_MAX = 200;
const PHONE = { min: 6, max: 15 } as const;

export interface SignInMessages {
  email: string;
  phone: string;
  password: string;
  tooLong: string;
}

export const signInShape = (m: SignInMessages) => ({
  identifier: z.string().trim().max(DETAILS_MAX, m.tooLong),
  password: z.string().max(DETAILS_MAX, m.tooLong),
});

const isPhone = (value: string): boolean => DIGITS.test(value) && value.length >= PHONE.min && value.length <= PHONE.max;

/** The rules that depend on how the account signs in; a guest has nothing to check. */
export function checkSignIn(authType: string, details: SignInForm, m: SignInMessages, report: (field: keyof SignInForm, message: string) => void): void {
  if (!hasSignInDetails(authType)) return;
  if (!details.password) report('password', m.password);
  const phone = authType === 'PHONE_PASSWORD';
  const ok = phone ? isPhone(details.identifier) : isEmail(details.identifier);
  if (!ok) report('identifier', phone ? m.phone : m.email);
}

export const signInSchema = (authType: string, m: SignInMessages) =>
  z.object(signInShape(m)).superRefine((details, ctx) => {
    checkSignIn(authType, details, m, (field, message) => ctx.addIssue({ code: 'custom', path: [field], message }));
  });

export type SignInForm = z.infer<z.ZodObject<ReturnType<typeof signInShape>>>;

export const BLANK_SIGN_IN: SignInForm = { identifier: '', password: '' };

export const toRotateInput = (form: SignInForm): SimulatorAccountRotateInput => ({ ...form });
