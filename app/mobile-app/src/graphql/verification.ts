import { gql } from '@/generated/graphql';

/**
 * The signed-in user's verifications. Without `types` the server answers only
 * Identity / Address / Email, for app versions released before Aadhaar, PAN and
 * the bank account; this version asks for every type.
 */
export const MyVerificationsDocument = gql(`
  query MobileMyVerifications($types: [VerificationType!]) {
    myVerifications(types: $types) {
      type
      status
      document_url
      address {
        line1
        line2
        city
        state
        pincode
        country
      }
      reject_reason
      aadhaar_last4
      pan_number
      bank {
        payout_method
        account_holder_name
        account_number
        ifsc_code
        upi_id
      }
      bank_check {
        state
        registered_name
        failure_reason
      }
      bank_attempts_left
      vendor_check {
        state
        registered_name
      }
      contact_number
    }
  }
`);

/** Which checks the active KYC vendor answers at once; both false = manual review. */
export const VerificationOptionsDocument = gql(`
  query MobileVerificationOptions {
    myVerificationOptions {
      pan_auto_check
      aadhaar_otp
    }
  }
`);

/** Submit/replace an IDENTITY document — moves it to PENDING. */
export const SubmitVerificationDocument = gql(`
  mutation MobileSubmitVerification($type: VerificationType!, $document_url: String!) {
    submitVerification(type: $type, document_url: $document_url) {
      type
      status
      document_url
    }
  }
`);

/** Submit a structured address for ADDRESS verification — moves it to PENDING. */
export const SubmitAddressVerificationDocument = gql(`
  mutation MobileSubmitAddressVerification(
    $line1: String!
    $line2: String
    $city: String!
    $state: String!
    $pincode: String!
    $country: String
  ) {
    submitAddressVerification(
      line1: $line1
      line2: $line2
      city: $city
      state: $state
      pincode: $pincode
      country: $country
    ) {
      type
      status
      address {
        line1
        line2
        city
        state
        pincode
        country
      }
    }
  }
`);

/** Submit the Aadhaar number and card — moves AADHAAR to PENDING. */
export const SubmitAadhaarVerificationDocument = gql(`
  mutation MobileSubmitAadhaarVerification($aadhaar_number: String!, $document_url: String!) {
    submitAadhaarVerification(aadhaar_number: $aadhaar_number, document_url: $document_url) {
      type
      status
    }
  }
`);

/** Submit the PAN (and the card, optional when a vendor checks it) — PENDING, or decided at once by the vendor. */
export const SubmitPanVerificationDocument = gql(`
  mutation MobileSubmitPanVerification($pan_number: String!, $document_url: String) {
    submitPanVerification(pan_number: $pan_number, document_url: $document_url) {
      type
      status
    }
  }
`);

/** Start Razorpay's ₹1 check on a bank account or UPI ID. */
export const SubmitBankVerificationDocument = gql(`
  mutation MobileSubmitBankVerification($input: BankVerificationInput!) {
    submitBankVerification(input: $input) {
      type
      status
      bank_check {
        state
      }
    }
  }
`);

/** Ask Razorpay for the answer to a ₹1 check still in progress. */
export const RefreshBankVerificationDocument = gql(`
  mutation MobileRefreshBankVerification {
    refreshBankVerification {
      type
      status
      bank_check {
        state
      }
    }
  }
`);

/** Ask the active vendor to send an OTP to the Aadhaar-linked phone. */
export const RequestAadhaarOtpDocument = gql(`
  mutation MobileRequestAadhaarOtp($aadhaar_number: String!) {
    requestAadhaarOtp(aadhaar_number: $aadhaar_number) {
      aadhaar_last4
      expires_in_seconds
    }
  }
`);

/** Check the Aadhaar OTP; approved on a name match, otherwise under review. */
export const VerifyAadhaarOtpDocument = gql(`
  mutation MobileVerifyAadhaarOtp($otp: String!) {
    verifyAadhaarOtp(otp: $otp) {
      type
      status
    }
  }
`);

/** Send a code to the account's own phone (SMS) or WhatsApp number; test_code only while no provider carries it. */
export const RequestMyNumberVerificationOtpDocument = gql(`
  mutation MobileRequestMyNumberVerificationOtp($field: ContactPhoneField!) {
    requestMyNumberVerificationOtp(field: $field) {
      expires_at
      resend_after_seconds
      test_code
    }
  }
`);

/** Check that code; the PHONE / WHATSAPP row comes back verified. */
export const ConfirmMyNumberVerificationOtpDocument = gql(`
  mutation MobileConfirmMyNumberVerificationOtp($field: ContactPhoneField!, $otp: String!) {
    confirmMyNumberVerificationOtp(field: $field, otp: $otp) {
      type
      status
    }
  }
`);
