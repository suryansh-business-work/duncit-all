import type { Verification } from '@duncit/verification';

/** The verification demo's rows: one of each type, in the states worth seeing (exactly what `myVerifications` answers with). */
export const ROSTER_ITEMS: Verification[] = [
  {
    type: 'IDENTITY',
    status: 'REJECTED',
    document_url: 'https://ik.imagekit.io/duncit/verifications/aadhaar-front.jpg',
    reject_reason: 'The date of birth is not readable — please re-upload a clearer scan.',
    address: null,
  },
  {
    type: 'ADDRESS',
    status: 'NOT_SUBMITTED',
    document_url: null,
    reject_reason: null,
    address: null,
  },
  {
    type: 'EMAIL',
    status: 'VERIFIED_BY_APP',
    document_url: null,
    reject_reason: null,
    address: null,
  },
  { type: 'PHONE', status: 'NOT_SUBMITTED', document_url: null, reject_reason: null, address: null, contact_number: '+91 ******5678' },
  { type: 'WHATSAPP', status: 'VERIFIED_BY_APP', document_url: null, reject_reason: null, address: null, contact_number: '+91 ******9898' },
  { type: 'AADHAAR', status: 'PENDING', document_url: null, reject_reason: null, address: null, aadhaar_last4: '5246' },
  { type: 'PAN', status: 'NOT_SUBMITTED', document_url: null, reject_reason: null, address: null, vendor_check: null },
  {
    type: 'BANK_ACCOUNT',
    status: 'PENDING',
    document_url: null,
    reject_reason: null,
    address: null,
    bank: { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '••••9012', ifsc_code: 'HDFC0001234', upi_id: '' },
    bank_check: { state: 'MISMATCH', registered_name: 'A RAO' },
    bank_attempts_left: 2,
  },
];
