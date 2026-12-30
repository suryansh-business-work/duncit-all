import { GraphQLError } from 'graphql';
import { UserModel } from '@modules/access/user/user.model';

/**
 * What an account must have before it can pay for anything: one proved way to
 * reach the buyer, their email address or their WhatsApp number.
 *
 * A member may join with only one of the two, so asking for both, or for a
 * profile phone number, would stop people from paying at all. The receipt
 * address, the billing address and (for a delivery) the courier's phone number
 * are typed on the checkout form itself and validated by each payment input.
 */

/** What can be missing, so a client can send the buyer to fix it. */
export type CheckoutRequirement = 'CONTACT_VERIFIED';

const MESSAGES: Record<CheckoutRequirement, string> = {
  CONTACT_VERIFIED: 'Verify your email address or WhatsApp number before checking out.',
};

/**
 * The requirements this account does not yet meet. Every branch of the shape is
 * optional AND nullable because that is what the user document really is — an
 * account that never filled any of this in has it missing outright.
 */
export function missingCheckoutRequirements(user: {
  auth?: { is_email_verified?: boolean | null } | null;
  communication?: { whatsapp?: { verified_at?: Date | string | null } | null } | null;
}): CheckoutRequirement[] {
  const proved = user.auth?.is_email_verified || user.communication?.whatsapp?.verified_at;
  return proved ? [] : ['CONTACT_VERIFIED'];
}

/** The fields the rule reads. */
const ELIGIBILITY_FIELDS = 'auth.is_email_verified communication.whatsapp.verified_at';

/** Refuse the payment when the account is not ready — every kind of checkout. */
export async function assertCheckoutEligible(userId: string): Promise<void> {
  const user = await UserModel.findById(userId).select(ELIGIBILITY_FIELDS);
  if (!user) {
    throw new GraphQLError('Account not found', { extensions: { code: 'NOT_FOUND' } });
  }
  const missing = missingCheckoutRequirements(user);
  if (missing.length === 0) return;
  throw new GraphQLError(missing.map((key) => MESSAGES[key]).join(' '), {
    extensions: { code: 'CHECKOUT_NOT_ELIGIBLE', missing },
  });
}
