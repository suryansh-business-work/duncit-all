import { useEffect, useRef, useState } from 'react';
import { useFormState, type Control, type FieldErrors } from 'react-hook-form';
import { DETAIL_SHEET_FIELDS, type DetailSheet } from './detailFields';
import type { CheckoutForm } from './queries';

const SHEETS = Object.keys(DETAIL_SHEET_FIELDS) as DetailSheet[];

/** Contact values shown read-only: nothing in the sheet can draw their error. */
const READ_ONLY_CONTACT = ['full_name', 'phone_extension', 'phone_number'] as const;

const messageAmong = (errors: FieldErrors<CheckoutForm>, names: readonly (keyof CheckoutForm)[]) =>
  names.map((name) => errors[name]?.message).find(Boolean);

/** The first message among a sheet's fields, if any of them is refused. */
const firstMessage = (errors: FieldErrors<CheckoutForm>, sheet: DetailSheet) =>
  messageAmong(errors, DETAIL_SHEET_FIELDS[sheet]);

/**
 * Which detail sheet is open, and what each one has wrong. A refused Pay opens
 * the first sheet holding an error, so the field cannot be missed.
 */
export function useDetailSheets(control: Control<CheckoutForm>) {
  const { errors, submitCount } = useFormState({ control });
  const [open, setOpen] = useState<DetailSheet | null>(null);
  const handled = useRef(0);

  useEffect(() => {
    if (submitCount === handled.current) return;
    handled.current = submitCount;
    const refused = SHEETS.find((sheet) => firstMessage(errors, sheet));
    if (refused) setOpen(refused);
  }, [submitCount, errors]);

  return {
    open,
    setOpen,
    readOnlyError: messageAmong(errors, READ_ONLY_CONTACT),
    errors: {
      contact: firstMessage(errors, 'contact'),
      billing: firstMessage(errors, 'billing'),
      gst: firstMessage(errors, 'gst'),
    },
  };
}
