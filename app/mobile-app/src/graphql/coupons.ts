import { gql } from '@/generated/graphql';

/** The codes the member can use now. mWeb's MY_COUPONS. */
export const MyCouponsDocument = gql(`
  query MobileMyCoupons {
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
`);
