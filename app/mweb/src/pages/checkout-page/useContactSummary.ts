import { useWatch, type Control } from 'react-hook-form';
import type { CheckoutContact, CheckoutForm } from './queries';

/**
 * The buyer's contact as the checkout shows it: straight from the loaded `me`
 * query, falling back to the form state so the display never depends on the
 * prefill reset landing before render.
 */
export function useContactSummary(control: Control<CheckoutForm>, contact: CheckoutContact | null) {
  const [fullName, email, ext, phone] = useWatch({
    control,
    name: ['full_name', 'email', 'phone_extension', 'phone_number'],
  });
  const resolvedExt = contact?.phoneExtension || ext || '';
  const resolvedPhone = contact?.phoneNumber || phone || '';
  return {
    name: contact?.fullName || fullName || '',
    email: contact?.email || email || '',
    // A number with no code in front of it, or a code with no number, is not a phone line.
    phone: resolvedPhone ? [resolvedExt, resolvedPhone].filter(Boolean).join(' ') : '',
  };
}
