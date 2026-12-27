import type { SchemaDefinition } from 'mongoose';
import { isValidGstin, normalizeGstin } from '@modules/finance/finance/gstRegistration';
import { badIntake, cappedText, requiredEmail, requiredPhone, requiredText } from './redress.intake';

/**
 * Who a business legally is, as rule 4(2) and 5(3)(a) of the E-Commerce Rules
 * want it published. Duncit and the pet store each keep their own record; this
 * is only the shape and the checks they share. A blank field stays blank on
 * every page: nothing here ever fills one in.
 */
export interface LegalEntity {
  legal_name: string;
  /** Private limited company, LLP, sole proprietorship: as registered. */
  entity_type: string;
  /** CIN, LLPIN, Udyam or shop registration number, whichever it holds. */
  registration_no: string;
  gstin: string;
  registered_address: string;
  /** Where it works from, when that is not the registered address. */
  business_address: string;
  support_email: string;
  support_phone: string;
}

export const LEGAL_ENTITY_KEYS = [
  'legal_name',
  'entity_type',
  'registration_no',
  'gstin',
  'registered_address',
  'business_address',
  'support_email',
  'support_phone',
] as const satisfies ReadonlyArray<keyof LegalEntity>;

export const legalEntityFields = (): SchemaDefinition =>
  Object.fromEntries(LEGAL_ENTITY_KEYS.map((key) => [key, { type: String, default: '', trim: true, maxlength: 500 }]));

export type LegalEntityInput = { [K in keyof LegalEntity]?: string | null };

function optionalGstin(value: unknown): string {
  const gstin = normalizeGstin(value);
  if (gstin && !isValidGstin(gstin)) badIntake('Enter a valid 15-character GSTIN');
  return gstin;
}

export const cleanLegalEntity = (input: LegalEntityInput): LegalEntity => ({
  legal_name: requiredText('Legal name', input.legal_name, 200),
  entity_type: cappedText('Business type', input.entity_type, 80),
  registration_no: cappedText('Registration number', input.registration_no, 40),
  gstin: optionalGstin(input.gstin),
  registered_address: requiredText('Registered address', input.registered_address, 500),
  business_address: cappedText('Business address', input.business_address, 500),
  support_email: requiredEmail(input.support_email),
  support_phone: requiredPhone(input.support_phone),
});

export const legalEntityOut = (doc: (LegalEntity & { updated_at?: Date }) | null): LegalEntity & { updated_at: string | null } => ({
  legal_name: doc?.legal_name ?? '',
  entity_type: doc?.entity_type ?? '',
  registration_no: doc?.registration_no ?? '',
  gstin: doc?.gstin ?? '',
  registered_address: doc?.registered_address ?? '',
  business_address: doc?.business_address ?? '',
  support_email: doc?.support_email ?? '',
  support_phone: doc?.support_phone ?? '',
  updated_at: doc?.updated_at?.toISOString() ?? null,
});
