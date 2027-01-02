import type { FieldErrors } from 'react-hook-form';

import type { CheckoutFormValues } from './checkout.types';

/** Which fields each checkout sheet holds, in the order the rows are read. */
export const DETAIL_SHEET_FIELDS = {
  contact: ['full_name', 'email', 'phone_extension', 'phone_number', 'delivery_phone'],
  billing: ['line1', 'line2', 'landmark', 'city', 'state', 'pincode', 'country', 'billing_email'],
  gst: ['gstin'],
} as const;

export type DetailSheet = keyof typeof DETAIL_SHEET_FIELDS;

/** Contact values shown read-only: nothing in the sheet can draw their error. */
const READ_ONLY_CONTACT = ['full_name', 'phone_extension', 'phone_number'] as const;

type Errors = FieldErrors<CheckoutFormValues>;
type FieldName = keyof CheckoutFormValues;

const messageAmong = (errors: Errors, names: readonly FieldName[]) =>
  names.map((name) => errors[name]?.message).find(Boolean);

/** The first message among a sheet's fields, if any of them is refused. */
export const sheetError = (errors: Errors, sheet: DetailSheet) =>
  messageAmong(errors, DETAIL_SHEET_FIELDS[sheet]);

export const readOnlyContactError = (errors: Errors) => messageAmong(errors, READ_ONLY_CONTACT);

/** The first refused field a sheet has an input for — the one to focus. */
export function fieldToFocus(errors: Errors, sheet: DetailSheet): string | null {
  const readOnly: readonly string[] = READ_ONLY_CONTACT;
  const refused = DETAIL_SHEET_FIELDS[sheet].find(
    (name) => !readOnly.includes(name) && errors[name],
  );
  return refused ?? null;
}
