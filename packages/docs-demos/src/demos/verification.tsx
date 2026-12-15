import {
  ADDRESS_ROWS,
  addressValuesFrom,
  bankAttemptsExhausted,
  bankCheckNoteKey,
  bankSummary,
  buildBankInput,
  DOCUMENT_NUMBER_CONFIG,
  documentNumberCopy,
  makeBankSchema,
  makeDocumentNumberSchema,
  buildAddressInput,
  isAddressComplete,
  isDocumentTooLarge,
  isVerificationLocked,
  isVerificationSettled,
  makeAddressSchema,
  rejectReasonOf,
  STATUS_META,
  TONE_CHIP_COLOR,
  TONE_HEX,
  uploadLabelKey,
  vendorCheckNoteKey,
  type AddressValues,
  type BankValues,
  type Verification,
  type VerificationOptions,
} from '@duncit/verification';
import { VerificationCards, fallbackT } from '@duncit/verification/mui';
import { defineDemo, defineDemos } from '../types';
import { ROSTER_ITEMS } from './verification-roster';
import { contactNumberDemo } from './verification-contact';
import { payoutAccountPickerDemo, recordBankCheckDemo } from './verification-record';

interface RosterMock {
  /** Exactly what `myVerifications` answers with. */
  items: Verification[];
  /** What `myVerificationOptions` answers: which checks the active KYC vendor does at once. */
  options: VerificationOptions;
}

interface AddressMock {
  values: AddressValues;
}

interface KycMock {
  aadhaar: string;
  pan: string;
  bank: BankValues;
  /** The bank row as the server answers it after the ₹1 check. */
  row: Verification;
}

interface DocumentMock {
  /** What a picker reported. Native gives base64 when it has no size. */
  size: number | null;
  base64: string;
}

export default defineDemos('verification', [
  defineDemo<RosterMock>({
    id: 'roster',
    title: 'The verification rows, as a member reads them',
    note: 'Turn options.aadhaar_otp on and the Aadhaar row becomes the OTP card; turn pan_auto_check on and the PAN card stops asking for a photo. Change any status to PENDING or APPROVED and that row loses its control — that is `isVerificationLocked`, and it is why an admin never approves one document having looked at another. Put text in reject_reason on a row that is not REJECTED and it stays hidden.',
    mock: {
      items: ROSTER_ITEMS,
      options: { aadhaar_otp: false, pan_auto_check: false },
    },
    render: (mock) => (
      <VerificationCards
        items={mock.items}
        options={mock.options}
        onChanged={() => undefined}
        onError={() => undefined}
      />
    ),
    compute: (mock) => ({
      'Row state': mock.items.map((item) => {
        const vendorNote = vendorCheckNoteKey(item);
        return {
          type: item.type,
          chip: fallbackT(STATUS_META[item.status].labelKey),
          tone: STATUS_META[item.status].tone,
          mui: TONE_CHIP_COLOR[STATUS_META[item.status].tone],
          native: TONE_HEX[STATUS_META[item.status].tone],
          locked: isVerificationLocked(item.status),
          settled: isVerificationSettled(item.status),
          reason: rejectReasonOf(item),
          vendorNote: vendorNote ? fallbackT(vendorNote) : null,
        };
      }),
      'PAN card asks for': fallbackT(documentNumberCopy('PAN', mock.options.pan_auto_check).submitKey),
      'Upload button reads': mock.items
        .filter((item) => item.type === 'IDENTITY')
        .map((item) => fallbackT(uploadLabelKey(item.status))),
      'Why locked and settled differ':
        'PENDING locks the control without being settled; REJECTED is neither. One rule read two ways is how the two copies of this screen drifted.',
    }),
  }),

  defineDemo<AddressMock>({
    id: 'address',
    title: 'What the address form accepts',
    note: 'Blank the pincode and both answers flip together — the on-submit check and the Zod schema read the same four required fields. Leave line2 and country empty and they are dropped from the input rather than sent as empty strings.',
    mock: {
      values: {
        line1: '  12 Turner Road  ',
        line2: '',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400050',
        country: '',
      },
    },
    compute: (mock) => {
      const parsed = makeAddressSchema(fallbackT).safeParse(mock.values);
      return {
        'Complete enough to submit': isAddressComplete(mock.values),
        'Schema verdict': parsed.success
          ? 'accepted'
          : parsed.error.issues.map((issue) => `${String(issue.path[0])}: ${issue.message}`),
        'Sent to submitAddressVerification': buildAddressInput(mock.values),
        'Form layout': ADDRESS_ROWS.map((row) =>
          row.map((field) => `${fallbackT(field.labelKey)}${field.required ? ' *' : ''}`),
        ),
        'Seeded from an empty account': addressValuesFrom({ address: null }),
      };
    },
  }),

  defineDemo<KycMock>({
    id: 'kyc',
    title: 'Aadhaar, PAN and the ₹1 bank check',
    note: 'Break one digit of the Aadhaar number and the checksum refuses it. Switch payout_method to UPI and the account number and IFSC stop being asked for. Set the row bank_check.state to IN_PROGRESS and the note becomes the Check status moment; set bank_attempts_left to 0 and the form stops.',
    mock: {
      aadhaar: '4991 1866 5246',
      pan: 'abcde1234f',
      bank: { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '123456789012', ifsc_code: 'hdfc0001234', upi_id: '' },
      row: {
        type: 'BANK_ACCOUNT',
        status: 'APPROVED',
        document_url: null,
        reject_reason: null,
        address: null,
        bank: { payout_method: 'IMPS', account_holder_name: 'Asha Rao', account_number: '••••9012', ifsc_code: 'HDFC0001234', upi_id: '' },
        bank_check: { state: 'MATCHED', registered_name: 'ASHA RAO' },
        bank_attempts_left: 2,
      },
    },
    compute: (mock) => {
      type Parsed = { success: true } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } };
      const verdict = (result: Parsed) =>
        result.success ? 'accepted' : result.error.issues.map((issue) => `${String(issue.path[0])}: ${issue.message}`);
      const noteKey = bankCheckNoteKey(mock.row);
      const aadhaar = DOCUMENT_NUMBER_CONFIG.AADHAAR;
      const pan = DOCUMENT_NUMBER_CONFIG.PAN;
      return {
        Aadhaar: verdict(makeDocumentNumberSchema(aadhaar, fallbackT).safeParse({ value: mock.aadhaar })),
        'Aadhaar sent as': aadhaar.toInput(mock.aadhaar),
        PAN: verdict(makeDocumentNumberSchema(pan, fallbackT).safeParse({ value: mock.pan })),
        'PAN sent as': pan.toInput(mock.pan),
        Bank: verdict(makeBankSchema(fallbackT).safeParse(mock.bank)),
        'Sent to submitBankVerification': buildBankInput(mock.bank),
        'Account on file': bankSummary(mock.row),
        'Note under the chip': noteKey ? fallbackT(noteKey) : null,
        'Daily checks used up': bankAttemptsExhausted(mock.row),
      };
    },
  }),

  defineDemo<DocumentMock>({
    id: 'document',
    title: 'The 4 MB identity-document cap',
    note: 'Set size to null and the base64 payload is measured instead — that is the native path, where a document picker often reports no size. The server only stores the URL, so this cap is the only thing enforcing it.',
    mock: {
      size: 5_242_880,
      base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk',
    },
    compute: (mock) => ({
      'Too large': isDocumentTooLarge({ size: mock.size, base64: mock.base64 }),
      'Measured from': mock.size === null ? 'the base64 payload' : 'the size the picker reported',
      'Message shown': fallbackT('verification.tooLarge'),
      'Base64 fallback only': isDocumentTooLarge({ base64: mock.base64 }),
    }),
  }),

  contactNumberDemo,
  recordBankCheckDemo,
  payoutAccountPickerDemo,
]);
