import {
  CONTACT_NUMBER_COPY,
  isContactField,
  isVerificationSettled,
  verificationOnFile,
  type Verification,
} from '@duncit/verification';
import { fallbackT } from '@duncit/verification/mui';
import { defineDemo } from '../types';

interface ContactMock {
  /** The PHONE / WHATSAPP rows exactly as `myVerifications` answers them (the number masked). */
  rows: Verification[];
}

/** Phone and WhatsApp: a code to the number already on the account, by SMS (MSG91) or on WhatsApp (AiSensy). */
export const contactNumberDemo = defineDemo<ContactMock>({
  id: 'contact',
  title: 'Phone and WhatsApp — a code to the number on file',
  note: 'Clear contact_number and the card stops offering a code: the number is changed in the profile, not here. Set a status to VERIFIED_BY_APP and its accordion turns green and starts closed; anything else is yellow and open.',
  mock: {
    rows: [
      { type: 'PHONE', status: 'NOT_SUBMITTED', document_url: null, reject_reason: null, address: null, contact_number: '+91 ******5678' },
      { type: 'WHATSAPP', status: 'VERIFIED_BY_APP', document_url: null, reject_reason: null, address: null, contact_number: '+91 ******9898' },
    ],
  },
  compute: (mock) => ({
    Rows: mock.rows.map((row) => {
      const onFile = verificationOnFile(row);
      const copy = isContactField(row.type) ? CONTACT_NUMBER_COPY[row.type] : null;
      const settled = isVerificationSettled(row.status);
      return {
        type: row.type,
        accordion: settled ? 'green, closed' : 'yellow, open',
        onFile: onFile ? `${fallbackT(onFile.labelKey)}: ${onFile.value}` : null,
        offersCode: Boolean(copy && row.contact_number && !settled),
        note: copy ? fallbackT(copy.noteKey) : null,
        codeSentLine: copy ? fallbackT(copy.sentKey) : null,
        noNumber: copy ? fallbackT(copy.missingKey) : null,
      };
    }),
  }),
});
