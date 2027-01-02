import { gql } from '@/generated/graphql';

/** Public finance settings (fee/GST/currency/gateway) — mWeb's PUBLIC_FINANCE. */
export const MobilePublicFinanceDocument = gql(`
  query MobilePublicFinanceSettings {
    publicFinanceSettings {
      platform_fee_pct
      gst_pct
      currency_symbol
      dummy_mode
      razorpay_enabled
    }
  }
`);

/** The GST rate the server bills a pod's booking at — mWeb's POD_CHECKOUT_GST. */
export const MobilePodCheckoutGstDocument = gql(`
  query MobilePodCheckoutGstRate($input: CheckoutQuoteInput!) {
    checkoutQuote(input: $input) {
      gst_pct
    }
  }
`);

/** How long a refund takes, for the payment failure dialog. Asked alone, so a checkout never waits on it. */
export const MobileRefundDaysDocument = gql(`
  query MobileRefundDays {
    publicFinanceSettings {
      refund_processing_days
    }
  }
`);

/** Contact + main-address prefill for checkout — mWeb's CHECKOUT_ME. */
export const MobileCheckoutMeDocument = gql(`
  query MobileCheckoutMe {
    me {
      user_id
      first_name
      last_name
      email
      phone_number
      phone_extension
      address {
        line1
        line2
        landmark
        city
        state
        pincode
        country
      }
    }
  }
`);

/** Persist the entered billing address as the user's main address (save-as-main). */
export const MobileCheckoutSaveAddressDocument = gql(`
  mutation MobileCheckoutSaveAddress($input: UpdateMyProfileInput!) {
    updateMyProfile(input: $input) {
      user_id
      address {
        line1
        line2
        landmark
        city
        state
        pincode
        country
      }
    }
  }
`);

/** The pod being booked — mWeb's CHECKOUT_POD (trimmed to what mobile renders). */
export const MobileCheckoutPodDocument = gql(`
  query MobileCheckoutPod($id: ID!) {
    pod(pod_doc_id: $id) {
      id
      pod_id
      pod_title
      pod_date_time
      pod_type
      pod_amount
      pod_mode
      venue_id
      host_venue {
        name
        address
        landmark
        image_urls
        maps_url
      }
      # Whether to ask podSmartIncentive for the buyer's unlocked offer at all.
      smart_incentive_enabled
      place_charges {
        label
        amount
        note
        is_mandatory
      }
      products_enabled
      product_requests {
        product_id
        product_name
        image_url
        unit_cost
        quantity
        available_count
        total_cost
      }
      product_cost_total
      zone_name
      pod_images_and_videos {
        url
        type
      }
    }
  }
`);

/** Simulated checkout — mWeb's DUMMY_CHECKOUT. Returns a payment record. */
export const MobileDummyCheckoutDocument = gql(`
  mutation MobileDummyCheckout($input: DummyCheckoutInput!) {
    dummyCheckout(input: $input) {
      id
      payment_id
      invoice_no
      total
      smart_incentive_amount
      smart_incentive_pct
      currency_symbol
      status
      paid_at
      created_at
      rental_lines { item_id name quantity rent deposit }
    }
  }
`);

/** Preview a coupon on the payment step — drives the strikethrough / Pay X UI. */
export const MobilePreviewCouponDocument = gql(`
  query MobilePreviewCoupon($input: CouponPreviewInput!) {
    previewCoupon(input: $input) {
      ok
      message
      code
      discount_pct
      original_total
      discount_amount
      final_total
      currency_symbol
    }
  }
`);

/** Active coupons a shopper can apply (global + this pod) — checkout picker. */
export const MobileAvailableCouponsDocument = gql(`
  query MobileAvailableCoupons($pod_id: ID) {
    availableCouponsForPod(pod_id: $pod_id) {
      id
      code
      description
      discount_pct
      min_order_amount
      scope
    }
  }
`);

/** Live checkout step 1 — create a Razorpay order + PENDING payment. */
export const MobileCreateRazorpayOrderDocument = gql(`
  mutation MobileCreateRazorpayOrder($input: RazorpayOrderInput!) {
    createRazorpayOrder(input: $input) {
      payment_doc_id
      key_id
      order_id
      amount
      currency
      name
      description
      prefill_email
      prefill_contact
      currency_symbol
      total
      free
      payment {
        id
        payment_id
        invoice_no
        total
        smart_incentive_amount
        smart_incentive_pct
        currency_symbol
        status
        paid_at
        created_at
      }
    }
  }
`);

/** Live checkout step 2 — verify the signature, finalize the payment. */
export const MobileVerifyRazorpayDocument = gql(`
  mutation MobileVerifyRazorpayPayment($input: VerifyRazorpayInput!) {
    verifyRazorpayPayment(input: $input) {
      id
      payment_id
      invoice_no
      total
      smart_incentive_amount
      smart_incentive_pct
      currency_symbol
      status
      paid_at
      created_at
      rental_lines { item_id name quantity rent deposit }
    }
  }
`);

/**
 * One payment of the buyer's own — mWeb's MY_PAYMENT. Polled ONLY when the
 * verify mutation dies in transport, so it is deliberately the cheapest read
 * that can answer the question: `payment(payment_doc_id)` is admin-guarded and
 * `myPayments` would pull the buyer's entire history to find one row, at the
 * exact moment the API is already struggling. Its selection matches the verify
 * mutation's, so a polled row is returned to the screen exactly as a verified
 * one would be.
 */
export const MobileMyPaymentDocument = gql(`
  query MobileMyPayment($id: ID!) {
    myPayment(payment_doc_id: $id) {
      id
      payment_id
      invoice_no
      total
      smart_incentive_amount
      smart_incentive_pct
      currency_symbol
      status
      paid_at
      created_at
      rental_lines { item_id name quantity rent deposit }
    }
  }
`);

/** Base64 PDF invoice for the completed payment — shared with pod history. */
export const MobileCheckoutInvoiceDocument = gql(`
  query MobileCheckoutInvoicePdf($id: ID!) {
    paymentInvoicePdfBase64(payment_doc_id: $id)
  }
`);
