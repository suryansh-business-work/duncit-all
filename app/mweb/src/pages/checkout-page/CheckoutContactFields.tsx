import { type Control } from 'react-hook-form';
import { Stack, type SxProps, type Theme } from '@mui/material';
import ContactSummaryCard from './ContactSummaryCard';
import DeliveryPhoneField from './DeliveryPhoneField';
import BillingAddressSection from './BillingAddressSection';
import GstSection from './GstSection';
import type { CheckoutContact, CheckoutForm } from './queries';
import type { PostalAddressParts } from './checkout';

interface Props {
  control: Control<CheckoutForm>;
  fieldSx: SxProps<Theme>;
  mainAddress: PostalAddressParts | null;
  hasMainAddress: boolean;
  contact: CheckoutContact | null;
  contactLoading: boolean;
  addressRequired: boolean;
  /** Whether this bill carries GST. Without it the buyer's GSTIN goes on no invoice, so it is not asked for. */
  gstCharged?: boolean;
  /** The order ships: ask for the number the courier will call. */
  deliveryPhone?: boolean;
}

/**
 * Checkout contact + billing block: a read-only contact summary (edited from the
 * profile, not here) over the Billing address and GST details accordions.
 */
export default function CheckoutContactFields({ control, fieldSx, mainAddress, hasMainAddress, contact, contactLoading, addressRequired, gstCharged = true, deliveryPhone = false }: Readonly<Props>) {
  return (
    <Stack spacing={1.5} data-testid="checkout-contact-fields">
      <ContactSummaryCard control={control} contact={contact} loading={contactLoading} />
      {deliveryPhone && <DeliveryPhoneField control={control} />}
      <BillingAddressSection
        control={control}
        fieldSx={fieldSx}
        mainAddress={mainAddress}
        hasMainAddress={hasMainAddress}
        addressRequired={addressRequired}
      />
      {gstCharged && <GstSection control={control} fieldSx={fieldSx} />}
    </Stack>
  );
}
