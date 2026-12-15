import { AADHAR_PATTERN, PAN_PATTERN } from '@duncit/forms';
import { bankAccountSchema, blankBankAccountValues, normalizeBankAccountValues, type BankAccountValues } from '../../forms/validation/bankAccount';
import type { ClubAdminRow } from './queries';
import {
  idDocumentProblem,
  idDocumentsOf,
  toIdDocumentsInput,
  type IdDocumentProblem,
  type IdDocumentValue,
} from '../../components/id-documents/idDocuments';
import type { IdDocumentKind } from '@duncit/gql-types';

/** A Club Admin's identity documents and payout account, as the edit dialog holds them. */
export interface ClubAdminDocuments {
  aadhar_number: string;
  pan_number: string;
  aadhar_image_url: string;
  pan_image_url: string;
  passport_photo_url: string;
  /** Driving Licence, Voter ID, Passport, Electricity Bill: each one listed is switched on. */
  id_documents: IdDocumentValue[];
  bank_account: BankAccountValues;
}

export const documentsOf = (row: ClubAdminRow): ClubAdminDocuments => ({
  aadhar_number: row.aadhar_number ?? '',
  pan_number: row.pan_number ?? '',
  aadhar_image_url: row.aadhar_image_url ?? '',
  pan_image_url: row.pan_image_url ?? '',
  passport_photo_url: row.passport_photo_url ?? '',
  id_documents: idDocumentsOf(row.id_documents),
  bank_account: row.bank_account ? normalizeBankAccountValues(row.bank_account) : blankBankAccountValues(),
});

export interface DocumentErrors {
  aadhar_number?: boolean;
  pan_number?: boolean;
  /** A switched-on document whose number cannot be saved. */
  id_documents?: Partial<Record<IdDocumentKind, IdDocumentProblem>>;
  bank_account?: string;
}

const bankStarted = (bank: BankAccountValues) => Object.values(bank).some((value) => String(value).trim() !== '');

/** Every field is optional; one that IS filled in must have the format the server stores. */
export function validateDocuments(docs: ClubAdminDocuments): DocumentErrors {
  const errors: DocumentErrors = {};
  const aadhaar = docs.aadhar_number.replace(/[\s-]/g, '');
  if (aadhaar && !AADHAR_PATTERN.test(aadhaar)) errors.aadhar_number = true;
  if (docs.pan_number && !PAN_PATTERN.test(docs.pan_number.trim().toUpperCase())) errors.pan_number = true;
  const idProblems = Object.fromEntries(
    docs.id_documents.flatMap((doc) => {
      const problem = idDocumentProblem(doc);
      return problem ? [[doc.kind, problem]] : [];
    }),
  );
  if (Object.keys(idProblems).length > 0) errors.id_documents = idProblems;
  if (bankStarted(docs.bank_account)) {
    const parsed = bankAccountSchema.safeParse(docs.bank_account);
    if (!parsed.success) errors.bank_account = parsed.error.issues[0]?.message ?? '';
  }
  return errors;
}

/** The update input's document fields — a blank bank account is left out so it never overwrites one. */
export const documentsInput = (docs: ClubAdminDocuments) => ({
  aadhar_number: docs.aadhar_number.trim(),
  pan_number: docs.pan_number.trim().toUpperCase(),
  aadhar_image_url: docs.aadhar_image_url,
  pan_image_url: docs.pan_image_url,
  passport_photo_url: docs.passport_photo_url,
  id_documents: toIdDocumentsInput(docs.id_documents),
  ...(bankStarted(docs.bank_account) ? { bank_account: docs.bank_account } : {}),
});
