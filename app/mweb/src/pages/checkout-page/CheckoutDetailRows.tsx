import type { ReactNode } from 'react';
import type { Control } from 'react-hook-form';
import { Alert, Stack, type SxProps, type Theme } from '@mui/material';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import LocationOnRoundedIcon from '@mui/icons-material/LocationOnRounded';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import { useTranslation } from '../../i18n/useTranslation';
import BillingFields from './BillingFields';
import CheckoutSheet from './CheckoutSheet';
import ContactSummaryCard from './ContactSummaryCard';
import DeliveryPhoneField from './DeliveryPhoneField';
import GstFields from './GstFields';
import RowCard from './RowCard';
import SummaryNavRow from './SummaryNavRow';
import { useDetailSheets } from './useDetailSheets';
import { useDetailSubtitles } from './useDetailSubtitles';
import type { CheckoutContact, CheckoutForm } from './queries';
import type { PostalAddressParts } from './checkout';

export interface CheckoutDetailRowsProps {
  control: Control<CheckoutForm>;
  fieldSx: SxProps<Theme>;
  mainAddress: PostalAddressParts | null;
  hasMainAddress: boolean;
  contact: CheckoutContact | null;
  contactLoading: boolean;
  addressRequired: boolean;
  /** Without GST on the bill the buyer's GSTIN goes on no invoice, so it is not asked for. */
  gstCharged?: boolean;
  /** The order ships: ask for the number the courier will call. */
  deliveryPhone?: boolean;
}

/**
 * Contact, billing and GST as compact rows, each opening its sheet. The gift
 * card checkout keeps them inline (CheckoutContactFields). Native twin:
 * forms/checkout/CheckoutDetailRows.
 */
export default function CheckoutDetailRows({
  control,
  fieldSx,
  mainAddress,
  hasMainAddress,
  contact,
  contactLoading,
  addressRequired,
  gstCharged = true,
  deliveryPhone = false,
}: Readonly<CheckoutDetailRowsProps>) {
  const { t } = useTranslation();
  const { open, setOpen, errors, readOnlyError } = useDetailSheets(control);
  const subtitles = useDetailSubtitles({ control, contact, contactLoading, deliveryPhone });
  const close = () => setOpen(null);
  const titles = {
    contact: t('mweb.checkout.contactDetails'),
    billing: t('mweb.checkout.billingAddress'),
    gst: t('mweb.checkout.gstDetails'),
  };
  const row = (sheet: keyof typeof titles, icon: ReactNode) => (
    <SummaryNavRow
      testId={`checkout-row-${sheet}`}
      icon={icon}
      title={titles[sheet]}
      subtitle={subtitles[sheet]}
      error={errors[sheet]}
      onClick={() => setOpen(sheet)}
    />
  );

  return (
    <>
      <RowCard testId="checkout-contact-fields">
        {row('contact', <PersonRoundedIcon />)}
        {row('billing', <LocationOnRoundedIcon />)}
        {gstCharged && row('gst', <ReceiptLongIcon />)}
      </RowCard>
      <CheckoutSheet id="contact" open={open === 'contact'} title={titles.contact} onClose={close}>
        <Stack spacing={1.5}>
          {readOnlyError && (
            <Alert data-testid="checkout-contact-error" severity="error">
              {readOnlyError}
            </Alert>
          )}
          <ContactSummaryCard control={control} contact={contact} loading={contactLoading} hideTitle />
          {deliveryPhone && <DeliveryPhoneField control={control} />}
        </Stack>
      </CheckoutSheet>
      <CheckoutSheet id="billing" open={open === 'billing'} title={titles.billing} onClose={close}>
        <BillingFields
          control={control}
          fieldSx={fieldSx}
          mainAddress={mainAddress}
          hasMainAddress={hasMainAddress}
          addressRequired={addressRequired}
        />
      </CheckoutSheet>
      {gstCharged && (
        <CheckoutSheet id="gst" open={open === 'gst'} title={titles.gst} onClose={close}>
          <GstFields control={control} fieldSx={fieldSx} />
        </CheckoutSheet>
      )}
    </>
  );
}
