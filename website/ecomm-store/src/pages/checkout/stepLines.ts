import type { AddressValues } from '../../components/address-form';
import type { CheckoutContact } from './useCheckoutState';

const joined = (parts: (string | undefined)[]): string => parts.filter(Boolean).join(', ');

/** Who the order is for, as one line. */
export const contactLine = (contact: CheckoutContact | null): string => joined([contact?.name, contact?.email, contact?.phone]);

/** Where it goes, as one line. */
export const addressLine = (address: AddressValues | null): string =>
  joined([address?.name, address?.line1, address?.line2, address?.landmark, address?.city, address?.state, address?.pincode]);
