import { Schema } from 'mongoose';
import { GraphQLError } from 'graphql';
import {
  DRIVING_LICENCE_PATTERN,
  ELECTRICITY_CONSUMER_NUMBER_PATTERN,
  PASSPORT_NUMBER_PATTERN,
  VOTER_ID_PATTERN,
  toIdNumber,
} from '@utils/field-formats';

/**
 * The ID documents onboarding may collect besides Aadhaar and PAN, on a Host
 * and a Club Admin alike. Onboarding asks for one of these in place of Aadhaar
 * where it can, so as little Aadhaar data as possible is held.
 */
export const ID_DOCUMENT_KINDS = ['DRIVING_LICENCE', 'VOTER_ID', 'PASSPORT', 'ELECTRICITY_BILL'] as const;
export type IdDocumentKind = (typeof ID_DOCUMENT_KINDS)[number];

/** One collected document. Being in a record's list is what switches it on. */
export interface IIdDocument {
  kind: IdDocumentKind;
  number: string;
  image_url: string;
}

export interface IdDocumentInput {
  kind: string;
  number?: string | null;
  image_url?: string | null;
}

/** The Mongoose shape of one entry, embedded as `id_documents: [idDocumentSchema]`. */
export const idDocumentSchema = new Schema<IIdDocument>(
  {
    kind: { type: String, enum: ID_DOCUMENT_KINDS, required: true },
    number: { type: String, default: '' },
    image_url: { type: String, default: '' },
  },
  { _id: false },
);

const RULES: Record<IdDocumentKind, { label: string; pattern: RegExp }> = {
  DRIVING_LICENCE: { label: 'Driving licence', pattern: DRIVING_LICENCE_PATTERN },
  VOTER_ID: { label: 'Voter ID', pattern: VOTER_ID_PATTERN },
  PASSPORT: { label: 'Passport', pattern: PASSPORT_NUMBER_PATTERN },
  ELECTRICITY_BILL: { label: 'Electricity bill consumer', pattern: ELECTRICITY_CONSUMER_NUMBER_PATTERN },
};

const MAX_URL = 1000;

const badInput = (message: string) => new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', field: 'id_documents' } });

/**
 * A record's ID documents as stored: each kind at most once, its number
 * cleaned and held to the pattern the Onboarding form uses, the scan link
 * length-capped. A caller that skips the form (an MCP tool, a hand-written
 * request) meets the same rules. Pure.
 */
export function validatedIdDocuments(input: readonly IdDocumentInput[]): IIdDocument[] {
  const seen = new Set<string>();
  return input.map(({ kind, number, image_url }) => {
    const rule = RULES[kind as IdDocumentKind];
    if (!rule) throw badInput(`Unknown ID document: ${kind}`);
    if (seen.has(kind)) throw badInput(`${rule.label} is listed twice`);
    seen.add(kind);
    const cleaned = toIdNumber(number ?? '');
    if (!cleaned) throw badInput(`${rule.label} number is required`);
    if (!rule.pattern.test(cleaned)) throw badInput(`${rule.label} number is not valid`);
    const url = (image_url ?? '').trim();
    if (url.length > MAX_URL) throw badInput(`${rule.label} image link must be ${MAX_URL} characters or fewer`);
    return { kind: kind as IdDocumentKind, number: cleaned, image_url: url };
  });
}

/** A stored list as the API returns it: plain objects, never Mongoose subdocuments. */
export const toIdDocumentsPub = (docs: readonly IIdDocument[] | null | undefined): IIdDocument[] =>
  (docs ?? []).map(({ kind, number, image_url }) => ({ kind, number: number ?? '', image_url: image_url ?? '' }));
