import { z } from 'zod';
import { EMAIL } from '@duncit/regex';

import { passwordPairFields } from './password-with-otp';
import type { Translate } from './translate';

/** RFC 5321's cap on an address — the server's own ceiling. */
export const KITCHEN_LOGIN_EMAIL_MAX = 254;

/**
 * A venue owner setting one staff screen's login (Venue Studio › Food Orders ›
 * Order screens) — the Partners console, mWeb and the native app bind this one
 * rule, and the server checks the same: an address of the shape the API
 * accepts (@duncit/regex EMAIL mirrors the server's) and a password of the
 * member policy's length, typed twice.
 *
 * Signing in on the screen itself is the console sign-in contract
 * (`makeConsoleLoginSchema`): an e-mail and a password, nothing more.
 */
export function makeKitchenLoginSchema(t: Translate) {
  return z
    .object({
      email: z
        .string()
        .trim()
        .min(1, t('venueFoodOwner.kitchen.emailRequired'))
        .max(KITCHEN_LOGIN_EMAIL_MAX, t('venueFoodOwner.kitchen.emailInvalid'))
        .regex(EMAIL, t('venueFoodOwner.kitchen.emailInvalid')),
      ...passwordPairFields(t),
    })
    .refine((data) => data.new_password === data.confirm_password, {
      message: t('mweb.auth.validation.passwordsMismatch'),
      path: ['confirm_password'],
    });
}

export type KitchenLoginValues = z.infer<ReturnType<typeof makeKitchenLoginSchema>>;

export const kitchenLoginDefaults: KitchenLoginValues = { email: '', new_password: '', confirm_password: '' };
