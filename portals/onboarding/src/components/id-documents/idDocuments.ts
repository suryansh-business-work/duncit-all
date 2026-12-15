import { isDrivingLicence, isElectricityConsumerNumber, isPassportNumber, isVoterId, toIdNumber } from '@duncit/regex';
import type { IdDocumentKind } from '@duncit/gql-types';

/** One switched-on ID document as a form holds it: the number as typed, the scan link. */
export interface IdDocumentValue {
  kind: IdDocumentKind;
  number: string;
  image_url: string;
}

export type IdDocumentProblem = 'required' | 'invalid';

interface IdDocumentConfig {
  kind: IdDocumentKind;
  isValid: (cleaned: string) => boolean;
  /** Localization keys, written out whole so the translation gate can find each one. */
  switchKey: string;
  numberKey: string;
  hintKey: string;
  imageKey: string;
}

/** The documents onboarding offers besides Aadhaar and PAN, in the order the form shows them. */
export const ID_DOCUMENTS: readonly IdDocumentConfig[] = [
  {
    kind: 'DRIVING_LICENCE',
    isValid: isDrivingLicence,
    switchKey: 'onboarding.idDocuments.collectDrivingLicence',
    numberKey: 'onboarding.idDocuments.drivingLicenceNumber',
    hintKey: 'onboarding.idDocuments.drivingLicenceHint',
    imageKey: 'onboarding.idDocuments.drivingLicenceImage',
  },
  {
    kind: 'VOTER_ID',
    isValid: isVoterId,
    switchKey: 'onboarding.idDocuments.collectVoterId',
    numberKey: 'onboarding.idDocuments.voterIdNumber',
    hintKey: 'onboarding.idDocuments.voterIdHint',
    imageKey: 'onboarding.idDocuments.voterIdImage',
  },
  {
    kind: 'PASSPORT',
    isValid: isPassportNumber,
    switchKey: 'onboarding.idDocuments.collectPassport',
    numberKey: 'onboarding.idDocuments.passportNumber',
    hintKey: 'onboarding.idDocuments.passportHint',
    imageKey: 'onboarding.idDocuments.passportImage',
  },
  {
    kind: 'ELECTRICITY_BILL',
    isValid: isElectricityConsumerNumber,
    switchKey: 'onboarding.idDocuments.collectElectricityBill',
    numberKey: 'onboarding.idDocuments.electricityConsumerNumber',
    hintKey: 'onboarding.idDocuments.electricityBillHint',
    imageKey: 'onboarding.idDocuments.electricityBillImage',
  },
];

const configOf = (kind: IdDocumentKind) => ID_DOCUMENTS.find((doc) => doc.kind === kind);

/** Why a switched-on document's number cannot be saved, or null when it can — the server's rule. */
export function idDocumentProblem(doc: Pick<IdDocumentValue, 'kind' | 'number'>): IdDocumentProblem | null {
  const cleaned = toIdNumber(doc.number);
  if (!cleaned) return 'required';
  return configOf(doc.kind)?.isValid(cleaned) ? null : 'invalid';
}

/** Turn one document on (blank) or off, keeping the others and their order. */
export function toggleIdDocument(docs: readonly IdDocumentValue[], kind: IdDocumentKind, on: boolean): IdDocumentValue[] {
  if (!on) return docs.filter((doc) => doc.kind !== kind);
  if (docs.some((doc) => doc.kind === kind)) return [...docs];
  return [...docs, { kind, number: '', image_url: '' }];
}

/** Change one switched-on document. */
export const patchIdDocument = (docs: readonly IdDocumentValue[], kind: IdDocumentKind, patch: Partial<Omit<IdDocumentValue, 'kind'>>) =>
  docs.map((doc) => (doc.kind === kind ? { ...doc, ...patch } : doc));

/** A stored list as the form holds it; a record saved before the field existed has none. */
export const idDocumentsOf = (docs: readonly { kind: IdDocumentKind; number?: string | null; image_url?: string | null }[] | null | undefined): IdDocumentValue[] =>
  (docs ?? []).map((doc) => ({ kind: doc.kind, number: doc.number ?? '', image_url: doc.image_url ?? '' }));

/** The mutation input: numbers cleaned the way the server stores them. */
export const toIdDocumentsInput = (docs: readonly IdDocumentValue[]) =>
  docs.map((doc) => ({ kind: doc.kind, number: toIdNumber(doc.number), image_url: doc.image_url.trim() }));
