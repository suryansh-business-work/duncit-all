import { GraphQLError } from 'graphql';
import { AADHAAR_PATTERN, PAN_PATTERN } from '@utils/field-formats';
import { validatedIdDocuments, type IdDocumentInput, type IIdDocument } from '@modules/access/verification/idDocument';
import { validatedBankAccountInput, type BankAccountInput, type IBankAccountVerification } from '@modules/finance/finance/bankAccount';

/**
 * A Club Admin's identity documents and payout account — the same set a Host
 * carries (Aadhaar, PAN, other ID documents, passport photo, bank account), none of it required:
 * a Club Admin is appointed before any of it is collected.
 */
export interface ClubAdminDocumentsInput {
  aadhar_number?: string | null;
  pan_number?: string | null;
  aadhar_image_url?: string | null;
  pan_image_url?: string | null;
  passport_photo_url?: string | null;
  id_documents?: IdDocumentInput[] | null;
  bank_account?: BankAccountInput;
}

/** What a document write sets on the record. */
export type ClubAdminDocumentsPatch = Partial<
  Record<'aadhar_number' | 'pan_number' | 'aadhar_image_url' | 'pan_image_url' | 'passport_photo_url', string>
> & { bank_account?: IBankAccountVerification; id_documents?: IIdDocument[] };

const URL_MAX = 1000;

const badInput = (message: string, field: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field } });

const text = (value: string | null | undefined) => String(value ?? '').trim();

/** An omitted field is left alone; an empty one clears it; a filled one must match `pattern`. */
function checkedNumber(value: string | null | undefined, clean: (v: string) => string, pattern: RegExp, message: string, field: string) {
  if (value === undefined) return undefined;
  const cleaned = clean(text(value));
  if (cleaned && !pattern.test(cleaned)) throw badInput(message, field);
  return cleaned;
}

function checkedUrl(value: string | null | undefined, field: string) {
  if (value === undefined) return undefined;
  const url = text(value);
  if (url.length > URL_MAX) throw badInput(`Keep the link under ${URL_MAX} characters.`, field);
  return url;
}

/**
 * The validated patch for the documents sent, `stored` being the record's current
 * bank so details re-sent unchanged pass (see validatedBankAccountInput). Pure.
 */
export function clubAdminDocumentsPatch(input: ClubAdminDocumentsInput, stored?: BankAccountInput): ClubAdminDocumentsPatch {
  const patch: ClubAdminDocumentsPatch = {
    aadhar_number: checkedNumber(input.aadhar_number, (v) => v.replaceAll(/[\s-]/g, ''), AADHAAR_PATTERN, 'Enter the 12-digit Aadhaar number exactly as printed on the card.', 'aadhar_number'),
    pan_number: checkedNumber(input.pan_number, (v) => v.replaceAll(/\s/g, '').toUpperCase(), PAN_PATTERN, 'Enter the 10-character PAN, such as ABCDE1234F.', 'pan_number'),
    aadhar_image_url: checkedUrl(input.aadhar_image_url, 'aadhar_image_url'),
    pan_image_url: checkedUrl(input.pan_image_url, 'pan_image_url'),
    passport_photo_url: checkedUrl(input.passport_photo_url, 'passport_photo_url'),
    id_documents: input.id_documents ? validatedIdDocuments(input.id_documents) : undefined,
    bank_account: input.bank_account === undefined ? undefined : validatedBankAccountInput(input.bank_account, stored),
  };
  // Only what was sent: Mongoose would write an undefined over the stored value.
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as ClubAdminDocumentsPatch;
}

/** The fields a redaction touches, whatever else the row carries. */
interface ClubAdminIdentityFields {
  aadhar_number: string;
  pan_number: string;
  aadhar_image_url: string;
  pan_image_url: string;
  passport_photo_url: string;
  id_documents: readonly object[];
  bank_account: object;
}

/**
 * A Club Admin's identity documents and payout account stripped, for a reader
 * who sees the record only from ANOTHER console (the clubs console lists a
 * club's admins). Name, contact and status survive; the documents stay with the
 * Club Admins console and the onboarding desk that review them. Pure.
 */
export const redactClubAdminIdentity = <R extends ClubAdminIdentityFields>(row: R): R => ({
  ...row,
  aadhar_number: '',
  pan_number: '',
  aadhar_image_url: '',
  pan_image_url: '',
  passport_photo_url: '',
  id_documents: [],
  bank_account: { payout_method: null, account_holder_name: '', account_number: '', ifsc_code: '', upi_id: '' },
});
