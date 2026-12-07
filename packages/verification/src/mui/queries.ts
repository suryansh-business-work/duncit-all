import { gql } from '@apollo/client';

/**
 * The server operations behind the verification screen.
 *
 * Held here rather than beside each page so mWeb and the partner console cannot
 * ask for different fields — the drift that made one surface render a reject
 * reason the other had never selected.
 *
 * Pass `types: ALL_VERIFICATION_TYPES` to get every card; without it the server
 * answers with the three types app versions before the KYC ones can draw.
 */
export const MY_VERIFICATIONS = gql`
  query MyVerifications($types: [VerificationType!]) {
    myVerifications(types: $types) {
      type
      status
      document_url
      reject_reason
      address {
        line1
        line2
        city
        state
        pincode
        country
      }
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
`;

/** What the page may offer now: a vendor PAN check (card optional), Aadhaar by OTP. */
export const VERIFICATION_OPTIONS = gql`
  query VerificationOptions {
    myVerificationOptions {
      pan_auto_check
      aadhaar_otp
    }
  }
`;

/** Submit/replace the IDENTITY document — moves it to Under Review. */
export const SUBMIT_VERIFICATION = gql`
  mutation SubmitVerification($type: VerificationType!, $document_url: String!) {
    submitVerification(type: $type, document_url: $document_url) {
      type
      status
    }
  }
`;

/** Submit the manual residential address — moves ADDRESS to Under Review. */
export const SUBMIT_ADDRESS_VERIFICATION = gql`
  mutation SubmitAddressVerification(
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
    }
  }
`;

/** Submit the Aadhaar number and card — moves AADHAAR to Under Review. */
export const SUBMIT_AADHAAR_VERIFICATION = gql`
  mutation SubmitAadhaarVerification($aadhaar_number: String!, $document_url: String!) {
    submitAadhaarVerification(aadhaar_number: $aadhaar_number, document_url: $document_url) {
      type
      status
    }
  }
`;

/** Submit the PAN (and the card, required unless a vendor checks the PAN). */
export const SUBMIT_PAN_VERIFICATION = gql`
  mutation SubmitPanVerification($pan_number: String!, $document_url: String) {
    submitPanVerification(pan_number: $pan_number, document_url: $document_url) {
      type
      status
    }
  }
`;

/** Start Razorpay's ₹1 check on a bank account or UPI ID. */
export const SUBMIT_BANK_VERIFICATION = gql`
  mutation SubmitBankVerification($input: BankVerificationInput!) {
    submitBankVerification(input: $input) {
      type
      status
      bank_check {
        state
      }
    }
  }
`;

/** Ask Razorpay for the answer to a ₹1 check still in progress. */
export const REFRESH_BANK_VERIFICATION = gql`
  mutation RefreshBankVerification {
    refreshBankVerification {
      type
      status
      bank_check {
        state
      }
    }
  }
`;

/** Send an OTP to the mobile number linked with this Aadhaar. */
export const REQUEST_AADHAAR_OTP = gql`
  mutation RequestAadhaarOtp($aadhaar_number: String!) {
    requestAadhaarOtp(aadhaar_number: $aadhaar_number) {
      aadhaar_last4
      expires_in_seconds
    }
  }
`;

/** Check the Aadhaar OTP; the row comes back approved, or under review when the names differ. */
export const VERIFY_AADHAAR_OTP = gql`
  mutation VerifyAadhaarOtp($otp: String!) {
    verifyAadhaarOtp(otp: $otp) {
      type
      status
    }
  }
`;

/** Send a code to the account's own phone (SMS) or WhatsApp number. test_code is set only while no provider can carry it. */
export const REQUEST_NUMBER_VERIFICATION_OTP = gql`
  mutation RequestMyNumberVerificationOtp($field: ContactPhoneField!) {
    requestMyNumberVerificationOtp(field: $field) {
      expires_at
      resend_after_seconds
      test_code
    }
  }
`;

/** Check that code; the PHONE / WHATSAPP row comes back verified. */
export const CONFIRM_NUMBER_VERIFICATION_OTP = gql`
  mutation ConfirmMyNumberVerificationOtp($field: ContactPhoneField!, $otp: String!) {
    confirmMyNumberVerificationOtp(field: $field, otp: $otp) {
      type
      status
    }
  }
`;
