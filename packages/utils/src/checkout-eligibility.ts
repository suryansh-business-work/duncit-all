/**
 * What an account must have before it can pay for anything: one proved way to
 * reach the buyer, their email address or their WhatsApp number.
 *
 * A member may join with only one of the two, so a checkout never asks for
 * both, nor for a profile phone number. Billing and delivery details are typed
 * on the checkout form itself.
 *
 * mWeb and the native app share this because rule 27 makes them one screen in
 * two frameworks. The server keeps its own copy on purpose: `server/src`
 * imports no `@duncit/*` package, so its gate is written where it is enforced.
 */

/** What can be missing. */
export type CheckoutRequirement = 'CONTACT_VERIFIED';

/** The account facts this rule reads — whatever shape the caller's `me` has. */
export interface CheckoutEligibilityInput {
  isEmailVerified?: boolean | null;
  /** `me.whatsapp_verified_at`. */
  whatsappVerifiedAt?: string | null;
}

/** The localization key describing each unmet requirement. */
export const CHECKOUT_REQUIREMENT_KEYS: Record<CheckoutRequirement, string> = {
  CONTACT_VERIFIED: 'mweb.checkout.needContactVerified',
};

/** What this account still has to do before it can pay. Empty means ready. */
export function missingCheckoutRequirements(
  input: CheckoutEligibilityInput
): CheckoutRequirement[] {
  return input.isEmailVerified || input.whatsappVerifiedAt ? [] : ['CONTACT_VERIFIED'];
}
