import { z } from 'zod';
import { EMAIL, GSTIN, PHONE_INTL_PLUS } from '@duncit/regex';

import type { Translate } from './translate';

/**
 * The details a business must publish: who it legally is, and its Grievance
 * Officer. Duncit's are edited in the Legal portal and the pet store's in the
 * ecomm portal; the two records never mix, only their rules are the same. The
 * limits are the server's own (`legalEntity.ts`, `redress.intake.ts`).
 */
export type LegalDetailsKind = 'entity' | 'officer';

export interface LegalDetailsField {
  name: string;
  required: boolean;
  max: number;
  multiline?: boolean;
}

export const LEGAL_DETAILS_FIELDS = {
  entity: [
    { name: 'legal_name', required: true, max: 200 },
    { name: 'entity_type', required: false, max: 80 },
    { name: 'registration_no', required: false, max: 40 },
    { name: 'gstin', required: false, max: 15 },
    { name: 'registered_address', required: true, max: 500, multiline: true },
    { name: 'business_address', required: false, max: 500, multiline: true },
    { name: 'support_email', required: true, max: 254 },
    { name: 'support_phone', required: true, max: 30 },
  ],
  officer: [
    { name: 'name', required: true, max: 120 },
    { name: 'designation', required: false, max: 120 },
    { name: 'email', required: true, max: 254 },
    { name: 'phone', required: true, max: 30 },
    { name: 'address', required: false, max: 500, multiline: true },
  ],
} as const satisfies Record<LegalDetailsKind, readonly LegalDetailsField[]>;

export type LegalDetailsValues = Record<string, string>;

/** What a field must look like once it is filled in. */
const SHAPES: Readonly<Record<string, { ok: (value: string) => boolean; key: string }>> = {
  gstin: { ok: (value) => GSTIN.test(value.toUpperCase()), key: 'shell.legalDetails.gstinInvalid' },
  support_email: { ok: (value) => EMAIL.test(value), key: 'shell.legalDetails.emailInvalid' },
  support_phone: { ok: (value) => PHONE_INTL_PLUS.test(value.replaceAll(/[\s()-]/g, '')), key: 'shell.legalDetails.phoneInvalid' },
};
const shapeOf = (name: string) => SHAPES[name] ?? SHAPES[`support_${name}`];

export function makeLegalDetailsSchema(t: Translate, kind: LegalDetailsKind) {
  const rule = (field: LegalDetailsField) => {
    const shape = shapeOf(field.name);
    let text = z.string().trim().max(field.max, t('shell.legalDetails.tooLong', { vars: { max: field.max } }));
    if (field.required) text = text.min(1, t('shell.legalDetails.required'));
    return shape ? text.refine((value) => value === '' || shape.ok(value), t(shape.key)) : text;
  };
  return z.object(Object.fromEntries(LEGAL_DETAILS_FIELDS[kind].map((field) => [field.name, rule(field)])));
}

/** The form's values from a saved record: only its own fields, blank when unset. */
export const toLegalDetailsValues = (kind: LegalDetailsKind, saved: object | null | undefined): LegalDetailsValues =>
  Object.fromEntries(LEGAL_DETAILS_FIELDS[kind].map(({ name }) => [name, String((saved as Record<string, unknown> | null)?.[name] ?? '')]));

/** Required details nobody has published yet. */
export const missingLegalDetails = (kind: LegalDetailsKind, saved: object | null | undefined): string[] => {
  const values = toLegalDetailsValues(kind, saved);
  return LEGAL_DETAILS_FIELDS[kind].filter((field) => field.required && !values[field.name]).map((field) => field.name);
};

/** Closing a complaint needs the reason: it is emailed to the person who raised it. */
export interface ComplaintAnswerValues {
  status: string;
  resolution: string;
}
export const COMPLAINT_RESOLUTION_MAX = 5000;

export const makeComplaintAnswerSchema = (t: Translate) =>
  z
    .object({
      status: z.string(),
      resolution: z.string().trim().max(COMPLAINT_RESOLUTION_MAX, t('shell.legalDetails.tooLong', { vars: { max: COMPLAINT_RESOLUTION_MAX } })),
    })
    .refine((values) => values.resolution !== '' || !['RESOLVED', 'REJECTED'].includes(values.status), {
      path: ['resolution'],
      message: t('shell.legalDetails.reasonRequired'),
    });
