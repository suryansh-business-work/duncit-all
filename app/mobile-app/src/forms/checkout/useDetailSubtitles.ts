import { useWatch, type Control } from 'react-hook-form';
import { checkoutDetailLines, type CheckoutDetailFlags } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

import type { CheckoutContact, CheckoutFormValues } from './checkout.types';
import { useContactSummary } from './useContactSummary';

type Args = CheckoutDetailFlags & {
  control: Control<CheckoutFormValues>;
  contact?: CheckoutContact | null;
};

/** One line per detail row, saying what will be sent with the payment. */
export function useDetailSubtitles({ control, contact, ...flags }: Args) {
  const { t } = useTranslation();
  const summary = useContactSummary(control, contact);
  const values = useWatch({ control });
  return checkoutDetailLines(summary, values, flags, t);
}
