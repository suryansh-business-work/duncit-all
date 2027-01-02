import { gql } from '@apollo/client';
import type { MyCouponRow } from '@duncit/utils';

/** The codes the member can use now. Native twin: graphql/coupons. */
export const MY_COUPONS = gql`
  query MyCoupons {
    myCoupons {
      id
      code
      description
      discount_pct
      min_order_amount
      valid_until
      expires_in_seconds
      offer_title
      offer_message
    }
  }
`;

export interface MyCouponsData {
  myCoupons: MyCouponRow[];
}
