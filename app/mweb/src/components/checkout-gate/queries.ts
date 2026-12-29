import { gql } from '@apollo/client';

/**
 * The account facts a checkout is refused without, and what the contact steps
 * need to prove one of them. Its own small query so every checkout surface can
 * ask the same question; Apollo serves them all from one cache entry rather
 * than three round trips.
 */
export const CHECKOUT_ELIGIBILITY = gql`
  query CheckoutEligibility {
    me {
      user_id
      email
      is_email_verified
      phone_extension
      phone_number
      whatsapp_extension
      whatsapp_number
      whatsapp_verified_at
    }
  }
`;

export interface CheckoutEligibilityMe {
  user_id: string;
  email: string | null;
  is_email_verified: boolean | null;
  phone_extension: string | null;
  phone_number: string | null;
  whatsapp_extension: string | null;
  whatsapp_number: string | null;
  whatsapp_verified_at: string | null;
}
