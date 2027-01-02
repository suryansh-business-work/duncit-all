import { useWatch, type Control } from 'react-hook-form';
import { checkoutDetailLines, type CheckoutDetailFlags } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useContactSummary } from './useContactSummary';
import type { CheckoutContact, CheckoutForm } from './queries';

type Args = CheckoutDetailFlags & {
  control: Control<CheckoutForm>;
  contact: CheckoutContact | null;
};

/** One line per detail row, saying what will be sent with the payment. */
export function useDetailSubtitles({ control, contact, ...flags }: Args) {
  const { t } = useTranslation();
  const summary = useContactSummary(control, contact);
  const values = useWatch({ control });
  return checkoutDetailLines(summary, values, flags, t);
}
