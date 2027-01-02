import { useWatch, type Control } from 'react-hook-form';

import type { CheckoutContact, CheckoutFormValues } from './checkout.types';

/** The buyer's contact as the checkout shows it: from the loaded profile,
 * falling back to the form prefill, which is still what gets sent on pay. */
export function useContactSummary(
  control: Control<CheckoutFormValues>,
  contact?: CheckoutContact | null,
) {
  const [fullName, email, phoneExtension, phoneNumber] = useWatch({
    control,
    name: ['full_name', 'email', 'phone_extension', 'phone_number'],
  });
  const ext = contact?.phone_extension || phoneExtension;
  const num = contact?.phone_number || phoneNumber;
  return {
    name: contact?.name || fullName,
    email: contact?.email || email,
    /** Empty without a number: a code alone is not a phone line. */
    phone: num ? [ext, num].filter(Boolean).join(' ') : '',
  };
}
