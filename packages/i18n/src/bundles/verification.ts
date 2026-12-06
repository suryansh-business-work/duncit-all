import type { NestedCatalogue } from '../catalogue';

/**
 * Account verification copy — a namespace of its own, not a surface's.
 *
 * @duncit/verification renders in the PARTNER console, in mWeb AND in the
 * native app, so this copy belongs to no single bundle. It used to live twice:
 * `partners.verification.*` in the catalogue, and English literals hard-coded
 * into mWeb's and the app's cards. The two halves had already drifted — mWeb's
 * upload button never reached a translator at all — which is exactly what rule
 * 38 exists to stop.
 *
 * `partners.verification.*` stays in the partners bundle until the seeded rows
 * for these keys exist; nothing reads it any more.
 */
export const VERIFICATION_BUNDLE: NestedCatalogue = {
  verification: {
    title: 'Verification',
    subtitle: 'Verify your identity, address and email',
    submitted: 'Submitted for review.',

    typeIdentity: 'Identity',
    typeAddress: 'Address',
    typeEmail: 'Email',

    statusNotSubmitted: 'Not Verified',
    statusPending: 'Under review',
    statusApproved: 'Verified',
    statusRejected: 'Rejected',
    statusVerifiedByApp: 'Verified by the App',

    upload: 'Upload document',
    reupload: 'Re-upload',
    uploading: 'Uploading…',
    uploadPhoto: 'Upload photo',
    uploadPdf: 'Upload PDF',
    tooLarge: 'Please upload a document under 4 MB.',
    docFailed: 'Could not submit the document.',
    photoPermission: 'Photo access is needed to upload a document.',

    emailNote: 'Your email is verified when you sign in — no action needed here.',

    line1: 'Address line 1',
    line2: 'Address line 2 (optional)',
    state: 'State',
    city: 'City',
    pincode: 'Pincode',
    country: 'Country (optional)',

    line1Placeholder: 'House / street',
    line2Placeholder: 'Apartment, landmark',
    statePlaceholder: 'e.g. Maharashtra',
    cityPlaceholder: 'e.g. Mumbai',
    pincodePlaceholder: 'e.g. 400001',
    countryPlaceholder: 'e.g. India',

    line1Required: 'Enter your street address',
    cityRequired: 'Enter your city',
    stateRequired: 'Enter your state',
    pincodeRequired: 'Enter your pincode',

    addressRequired: 'Address line, city, state and pincode are required.',
    addressFailed: 'Could not submit the address.',
    submitAddress: 'Submit address',
    updateAddress: 'Update address',
    submitting: 'Submitting…',

    typeAadhaar: 'Aadhaar',
    typePan: 'PAN',
    typeBankAccount: 'Bank account / UPI',

    chooseCard: 'Choose card',
    cardChosen: 'Card chosen',
    cardRequired: 'Choose a photo or PDF of the card first.',
    submitForReview: 'Submit for review',
    kycFailed: 'Could not submit. Please try again.',

    aadhaarNumber: 'Aadhaar number',
    aadhaarPlaceholder: 'e.g. 1234 5678 9012',
    aadhaarRequired: 'Enter your Aadhaar number',
    aadhaarInvalid: 'Enter the 12-digit Aadhaar number exactly as printed on the card',
    aadhaarNote: 'We keep only the last 4 digits. Add a photo or PDF of the front of your card.',
    aadhaarOnFile: 'Aadhaar on file',

    panNumber: 'PAN',
    panPlaceholder: 'e.g. ABCDE1234F',
    panRequired: 'Enter your PAN',
    panInvalid: 'Enter the 10-character PAN, such as ABCDE1234F',
    panNote: 'Add a clear photo or PDF of your PAN card.',
    panOnFile: 'PAN on file',

    payoutMethod: 'Verify by',
    methodUpi: 'UPI',
    methodImps: 'Bank account (IMPS)',
    methodNeft: 'Bank account (NEFT)',
    holderName: 'Account holder name',
    holderPlaceholder: 'Exactly as your bank has it',
    holderRequired: 'Enter the account holder name',
    accountNumber: 'Account number',
    accountNumberPlaceholder: 'e.g. 123456789012',
    accountNumberRequired: 'Enter the account number',
    accountNumberInvalid: 'Account number must be 6 to 18 digits',
    ifscCode: 'IFSC code',
    ifscPlaceholder: 'e.g. HDFC0001234',
    ifscRequired: 'Enter the IFSC code',
    ifscInvalid: 'IFSC must be 11 characters, such as HDFC0001234',
    upiId: 'UPI ID',
    upiPlaceholder: 'e.g. name@okhdfc',
    upiRequired: 'Enter your UPI ID',
    upiInvalid: 'UPI ID must look like name@bank',

    bankNote: 'We send ₹1 to this account through Razorpay to confirm it is yours. A UPI ID is confirmed with your UPI app.',
    verifyBank: 'Verify with ₹1',
    verifyingBank: 'Checking…',
    bankChecking: 'Your bank is confirming this account. This usually takes a few seconds.',
    checkStatus: 'Check status',
    bankMatched: 'Confirmed by your bank.',
    bankMismatch: 'Your bank has this account under a different name. Our team will review it.',
    bankRegisteredName: 'Name at the bank',
    bankOnFile: 'Account on file',
    bankAttemptsLeft: 'Checks left today',
    bankNoAttempts: 'You have used all bank checks for today. Please try again tomorrow.',
    bankFailed: 'Could not verify the account. Please try again.',
    changeAccount: 'Change account',
    cancel: 'Cancel',

    panAutoNote: 'We check your PAN with the Income Tax records. Adding a photo of the card is optional.',
    verifyPan: 'Verify PAN',
    aadhaarOtpNote: 'We send an OTP to the mobile number linked with your Aadhaar. Only the last four digits are kept.',
    sendOtp: 'Send OTP',
    sendingOtp: 'Sending…',
    otpSent: 'OTP sent to the mobile number linked with Aadhaar',
    otpLabel: 'OTP',
    otpPlaceholder: '6-digit OTP',
    otpRequired: 'Enter the OTP',
    otpInvalid: 'Enter the 6-digit OTP',
    verifyOtp: 'Verify',
    verifyingOtp: 'Verifying…',
    changeNumber: 'Change number',
    otpFailed: 'Could not verify. Please try again.',
    useCardInstead: 'Upload Aadhaar card instead',
    useOtpInstead: 'Verify with OTP instead',
    vendorMatched: 'Verified with the official record.',
    vendorMismatch: 'The official record has a different name. Our team will review it.',
    vendorPending: 'Our team will review this shortly.',
    recordName: 'Name on record',

    /** The verification trail (Onboarding › Verification › Logs, admin user details). */
    logs: {
      title: 'Verification log',
      empty: 'No verification activity yet.',
      search: 'Search message or last 4 digits',
      when: 'When',
      person: 'Person',
      by: 'By',
      check: 'Check',
      document: 'Document',
      vendor: 'Vendor',
      outcome: 'Outcome',
      message: 'Details',
      withLast4: '{message} · Last 4 {last4}',
      mode: 'Mode',
      testMode: 'Test',
      liveMode: 'Live',
      system: 'System',
      vendors: {
        SANDBOX: 'Sandbox',
        CASHFREE: 'Cashfree',
        SUREPASS: 'Surepass',
        RAZORPAY: 'Razorpay',
        MANUAL: 'Manual',
      },
      actions: {
        PAN_CHECK: 'PAN check',
        AADHAAR_OTP: 'Aadhaar OTP sent',
        AADHAAR_VERIFY: 'Aadhaar OTP check',
        BANK_CHECK: 'Bank ₹1 check',
        REVIEW: 'Admin review',
        SETTINGS: 'Settings change',
      },
      outcomes: {
        SENT: 'Sent',
        MATCHED: 'Matched',
        MISMATCH: 'Name differs',
        INVALID: 'Not found',
        WRONG_OTP: 'Wrong OTP',
        ERROR: 'Vendor error',
        IN_PROGRESS: 'In progress',
        FAILED: 'Failed',
        APPROVED: 'Approved',
        REJECTED: 'Rejected',
        CHANGED: 'Changed',
      },
    },
  },
};
