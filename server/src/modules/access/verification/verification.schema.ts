export const verificationTypeDefs = /* GraphQL */ `
  "An ID document onboarding may collect besides Aadhaar and PAN (preferred over Aadhaar)."
  enum IdDocumentKind {
    DRIVING_LICENCE
    VOTER_ID
    PASSPORT
    ELECTRICITY_BILL
  }

  "One collected ID document; being listed is what switches it on."
  type IdDocument {
    kind: IdDocumentKind!
    "Upper case, spaces, slashes and dashes removed."
    number: String!
    image_url: String!
  }

  input IdDocumentInput {
    kind: IdDocumentKind!
    number: String!
    image_url: String
  }

  enum VerificationType {
    IDENTITY
    ADDRESS
    EMAIL
    "The account's contact number, proved by an SMS code (MSG91)."
    PHONE
    "The account's WhatsApp number, proved by a WhatsApp code (AiSensy)."
    WHATSAPP
    AADHAAR
    PAN
    BANK_ACCOUNT
  }

  enum VerificationStatus {
    NOT_SUBMITTED
    PENDING
    APPROVED
    REJECTED
    VERIFIED_BY_APP
  }

  "Where the ₹1 bank check stands: IN_PROGRESS (waiting for the bank), MATCHED (confirmed, name matched — approved), MISMATCH (confirmed under another name — an admin decides), FAILED (the bank could not confirm the account)."
  enum BankCheckState {
    IN_PROGRESS
    MATCHED
    MISMATCH
    FAILED
  }

  "An outside KYC vendor for PAN and Aadhaar checks."
  enum KycVendor {
    SANDBOX
    CASHFREE
    SUREPASS
  }

  "The verification vendor setting: one vendor, or NONE for a manual review of every PAN and Aadhaar."
  enum KycVendorMode {
    NONE
    SANDBOX
    CASHFREE
    SUREPASS
  }

  "Where a vendor's PAN or Aadhaar check stands: IN_PROGRESS, MATCHED (record name matches the profile — approved), MISMATCH (another name — an admin decides), INVALID (no such PAN — rejected), ERROR (the vendor could not answer — an admin reviews)."
  enum VendorCheckState {
    IN_PROGRESS
    MATCHED
    MISMATCH
    INVALID
    ERROR
  }

  "What the outside vendor said about a PAN or an Aadhaar."
  type VerificationVendorCheck {
    vendor: KycVendor!
    state: VendorCheckState!
    "The holder's name as the Income Tax or UIDAI record has it."
    registered_name: String
    failure_reason: String
    "True when the check went to the vendor's free test environment."
    test_mode: Boolean!
    checked_at: String
  }

  type Address {
    line1: String
    line2: String
    city: String
    state: String
    pincode: String
    country: String
  }

  "The bank account or UPI ID a BANK_ACCOUNT verification is about. The account number is masked to its last four for the person themselves."
  type VerificationBank {
    payout_method: WithdrawalMethod!
    account_holder_name: String!
    account_number: String!
    ifsc_code: String!
    upi_id: String!
  }

  "What Razorpay's ₹1 check found."
  type VerificationBankCheck {
    state: BankCheckState!
    "The account holder's name as the bank or UPI app holds it."
    registered_name: String
    failure_reason: String
    checked_at: String
  }

  type Verification {
    type: VerificationType!
    status: VerificationStatus!
    document_url: String
    address: Address
    "AADHAAR: the last four digits — the only part Duncit keeps."
    aadhaar_last4: String
    "PAN: masked to the last four for the person themselves, whole for staff."
    pan_number: String
    bank: VerificationBank
    bank_check: VerificationBankCheck
    "AADHAAR / PAN checked by an outside vendor: what it found."
    vendor_check: VerificationVendorCheck
    "PHONE / WHATSAPP: the number on the account with its country code — masked to the last four for the person themselves, whole for staff. Null when the account has no such number."
    contact_number: String
    "BANK_ACCOUNT on myVerifications: ₹1 checks the person may still start in the next 24 hours."
    bank_attempts_left: Int
    reject_reason: String
    reviewed_at: String
    updated_at: String
  }

  "Server-side table page for the shared table engine (userVerificationsTable)."
  type VerificationTablePage {
    rows: [Verification!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "A bank account (IMPS / NEFT: holder, number, IFSC) or a UPI ID (holder, UPI ID) to verify with Razorpay's ₹1 check."
  input BankVerificationInput {
    payout_method: WithdrawalMethod!
    account_holder_name: String!
    account_number: String
    ifsc_code: String
    upi_id: String
  }

  "What the signed-in person's verification page may offer now. Never names the vendor."
  type VerificationOptions {
    "PAN is checked by a vendor against the Income Tax record; the PAN card is optional."
    pan_auto_check: Boolean!
    "Aadhaar can be verified with an OTP to the Aadhaar-linked mobile number (requestAadhaarOtp, then verifyAadhaarOtp)."
    aadhaar_otp: Boolean!
    "Vendor checks (PAN checks and Aadhaar OTPs) the person may still start in the next 24 hours; null when no vendor is active."
    vendor_checks_left: Int
  }

  "An Aadhaar OTP was sent to the mobile number linked with the Aadhaar."
  type AadhaarOtpRequest {
    aadhaar_last4: String!
    expires_in_seconds: Int!
  }

  "One vendor as the Settings page shows it: are its keys set in Tech > Environment. Never a key's value."
  type KycVendorStatus {
    vendor: KycVendor!
    configured: Boolean!
    test_mode: Boolean!
    "False for a vendor without an Aadhaar OTP flow (Cashfree): Aadhaar stays a manual review while it is active."
    aadhaar_otp: Boolean!
  }

  "Onboarding > Verification > Settings."
  type VerificationSettings {
    kyc_vendor: KycVendorMode!
    "Vendor checks one person may start in 24 hours (1-10)."
    kyc_vendor_daily_attempts: Int!
    "₹1 bank checks one person may start in 24 hours (1-10)."
    bank_verification_daily_attempts: Int!
    vendors: [KycVendorStatus!]!
    updated_at: String
  }

  "Leave a field out to keep it. Switching a vendor on needs its keys in Tech > Environment first."
  input VerificationSettingsInput {
    kyc_vendor: KycVendorMode
    "1-10, whole number."
    kyc_vendor_daily_attempts: Int
    "1-10, whole number."
    bank_verification_daily_attempts: Int
  }

  "One line of the verification trail: a vendor call, a ₹1 bank check, an admin verdict or a settings change. Never a full number or a key."
  type VerificationLog {
    id: ID!
    user_id: ID
    user_name: String!
    actor_id: ID
    actor_name: String!
    type: VerificationType
    "SANDBOX, CASHFREE, SUREPASS, RAZORPAY, MANUAL, MSG91 (phone SMS codes) or AISENSY (WhatsApp codes)."
    vendor: String!
    "PAN_CHECK, AADHAAR_OTP, AADHAAR_VERIFY, BANK_CHECK, REVIEW, SETTINGS, PHONE_OTP, PHONE_VERIFY, WHATSAPP_OTP or WHATSAPP_VERIFY."
    action: String!
    outcome: String!
    message: String!
    detail_last4: String!
    test_mode: Boolean!
    created_at: String!
  }

  type VerificationLogPage {
    rows: [VerificationLog!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "A CRM lead's Verification tab: the matched Duncit account's verifications, masked. user_id is null when no account matches the lead's contacts."
  type LeadVerifications {
    user_id: ID
    full_name: String
    verifications: [Verification!]!
  }

  extend type Query {
    "What the signed-in person's verification page may offer now: vendor PAN check, Aadhaar OTP."
    myVerificationOptions: VerificationOptions!
    "Onboarding > Verification > Settings — onboarding managers and super admins."
    verificationSettings: VerificationSettings!
    "Onboarding > Verification > Logs (newest first); user_id narrows it to one person. Onboarding managers and admins."
    verificationLogsTable(user_id: ID, query: TableQueryInput): VerificationLogPage!
    "The verifications of the Duncit account matched to a CRM lead — CRM managers."
    crmLeadVerifications(entity_type: CrmEntityType!, lead_id: ID!): LeadVerifications!
    "The signed-in user's verifications (NOT_SUBMITTED when absent). Without types: IDENTITY, ADDRESS and EMAIL only — what app versions before PHONE, WHATSAPP, AADHAAR, PAN and BANK_ACCOUNT can draw. PHONE and WHATSAPP read VERIFIED_BY_APP once a code proved the number."
    myVerifications(types: [VerificationType!]): [Verification!]!
    "A user's verifications — admin review (user details)."
    userVerifications(user_id: ID!, types: [VerificationType!]): [Verification!]!
    "Server-side table page over a user's verifications, every type — admin review (user details)."
    userVerificationsTable(user_id: ID!, query: TableQueryInput): VerificationTablePage!
  }

  extend type Mutation {
    "Submit/replace an IDENTITY document — moves it to PENDING."
    submitVerification(type: VerificationType!, document_url: String!): Verification!
    "Submit a structured address for ADDRESS verification — moves it to PENDING."
    submitAddressVerification(
      line1: String!
      line2: String
      city: String!
      state: String!
      pincode: String!
      country: String
    ): Verification!
    "Submit an Aadhaar card for review — moves AADHAAR to PENDING. The number is checked (shape and checksum) and only its last four digits are kept."
    submitAadhaarVerification(aadhaar_number: String!, document_url: String!): Verification!
    "Submit a PAN. With no vendor active the PAN card is required and goes to an admin (PENDING). With a vendor active (myVerificationOptions.pan_auto_check) the card is optional: the vendor checks the number and the row comes back APPROVED, REJECTED, or PENDING for an admin."
    submitPanVerification(pan_number: String!, document_url: String): Verification!
    "Send an Aadhaar OTP to the mobile number linked with this Aadhaar (only when myVerificationOptions.aadhaar_otp). Only the last four digits are kept."
    requestAadhaarOtp(aadhaar_number: String!): AadhaarOtpRequest!
    "Verify the 6-digit Aadhaar OTP: APPROVED when the UIDAI name matches the profile, otherwise PENDING for an admin."
    verifyAadhaarOtp(otp: String!): Verification!
    "Save Onboarding > Verification > Settings — onboarding managers and super admins. Every change is logged."
    updateVerificationSettings(input: VerificationSettingsInput!): VerificationSettings!
    "Verify a bank account or UPI ID with Razorpay's ₹1 check (a few per day, set in Onboarding > Verification > Settings). Approved at once when the bank's name matches; otherwise an admin reviews it."
    submitBankVerification(input: BankVerificationInput!): Verification!
    "Send a code to the signed-in account's own number: field PHONE by SMS (MSG91), WHATSAPP by WhatsApp (AiSensy). The number is read from the account, never typed here; refused when there is none, it is already verified, or another account holds it."
    requestMyNumberVerificationOtp(field: ContactPhoneField!): PhoneOtpRequestResult!
    "Check the code from requestMyNumberVerificationOtp; the PHONE or WHATSAPP row comes back VERIFIED_BY_APP."
    confirmMyNumberVerificationOtp(field: ContactPhoneField!, otp: String!): Verification!
    "Ask Razorpay for the answer to the signed-in user's ₹1 check still in progress."
    refreshBankVerification: Verification!
    "Approve or reject a user's verification under review — admin only. A BANK_ACCOUNT is reviewed only when its bank-held name did not match."
    reviewVerification(
      user_id: ID!
      type: VerificationType!
      status: VerificationStatus!
      reject_reason: String
    ): Verification!
  }
`;
