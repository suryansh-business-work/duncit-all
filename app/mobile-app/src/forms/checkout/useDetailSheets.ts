import { useEffect, useRef, useState } from 'react';
import { useFormState, type Control } from 'react-hook-form';

import type { CheckoutFormValues } from './checkout.types';
import {
  DETAIL_SHEET_FIELDS,
  fieldToFocus,
  readOnlyContactError,
  sheetError,
  type DetailSheet,
} from './detailFields';

const SHEETS = Object.keys(DETAIL_SHEET_FIELDS) as DetailSheet[];

/**
 * Which detail sheet is open, and what each one has wrong. A refused Pay opens
 * the first sheet holding an error and names the field to focus in it, so it
 * cannot be missed. mWeb twin: checkout-page/useDetailSheets.
 */
export function useDetailSheets(control: Control<CheckoutFormValues>) {
  const { errors, submitCount } = useFormState({ control });
  const [open, setOpen] = useState<DetailSheet | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const handled = useRef(0);

  useEffect(() => {
    if (submitCount === handled.current) return;
    handled.current = submitCount;
    const refused = SHEETS.find((sheet) => sheetError(errors, sheet));
    if (!refused) return;
    setFocus(fieldToFocus(errors, refused));
    setOpen(refused);
  }, [submitCount, errors]);

  return {
    open,
    focus,
    // A sheet the buyer opens by hand takes no focus of its own.
    openSheet: (sheet: DetailSheet) => {
      setFocus(null);
      setOpen(sheet);
    },
    close: () => setOpen(null),
    readOnlyError: readOnlyContactError(errors),
    errors: {
      contact: sheetError(errors, 'contact'),
      billing: sheetError(errors, 'billing'),
      gst: sheetError(errors, 'gst'),
    },
  };
}
