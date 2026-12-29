import { useQuery } from '@apollo/client/react';
import { missingCheckoutRequirements, type CheckoutRequirement } from '@duncit/utils';
import { CHECKOUT_ELIGIBILITY, type CheckoutEligibilityMe } from './queries';

export interface CheckoutEligibility {
  me: CheckoutEligibilityMe | null;
  /** What the account still has to do. Empty means it can pay. */
  missing: CheckoutRequirement[];
  /** True until the answer is known — never block a button on a pending read. */
  loading: boolean;
  ready: boolean;
  /** Ask again, after a contact has just been proved. */
  refetch: () => Promise<unknown>;
}

/**
 * Whether this account may pay, and what is stopping it: one proved contact,
 * the email or the WhatsApp number, is enough for every checkout.
 *
 * The server refuses the payment itself, so this exists purely so the buyer
 * finds out BEFORE filling in a card rather than after. While the answer is
 * still loading nothing is claimed to be missing — a gate that flashes on a
 * cold cache reads as a rejection.
 */
export function useCheckoutEligibility(): CheckoutEligibility {
  // USER_INFO already holds these fields, so this answers from the cache.
  const { data, loading, refetch } = useQuery<{ me: CheckoutEligibilityMe | null }>(CHECKOUT_ELIGIBILITY, {
    fetchPolicy: 'cache-first',
  });
  const me = data?.me ?? null;
  const missing = me
    ? missingCheckoutRequirements({
        isEmailVerified: me.is_email_verified,
        whatsappVerifiedAt: me.whatsapp_verified_at,
      })
    : [];
  return { me, missing, loading: loading && !me, ready: !!me && missing.length === 0, refetch };
}
