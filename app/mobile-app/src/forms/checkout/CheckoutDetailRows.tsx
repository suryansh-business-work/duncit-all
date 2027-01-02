import { useWatch, type Control } from 'react-hook-form';
import { Text } from 'tamagui';

import { CheckoutSheet } from '@/components/checkout/CheckoutSheet';
import { RowCard } from '@/components/checkout/RowCard';
import { SummaryNavRow, type SummaryNavRowProps } from '@/components/checkout/SummaryNavRow';
import { FieldFocusContext } from '@/components/FormTextField/FieldFocusContext';
import { useTranslation } from '@/hooks/useTranslation';

import type { CheckoutContact, CheckoutFormValues, CheckoutMainAddress } from './checkout.types';
import { BillingBody } from './CheckoutBillingSection/BillingBody';
import { GstBody } from './CheckoutBillingSection/GstBody';
import { CheckoutContactFields } from './CheckoutContactFields';
import type { DetailSheet } from './detailFields';
import { useDetailSheets } from './useDetailSheets';
import { useDetailSubtitles } from './useDetailSubtitles';

interface Props {
  control: Control<CheckoutFormValues>;
  mainAddress: CheckoutMainAddress | null;
  contact: CheckoutContact | null;
  contactLoading: boolean;
  addressRequired: boolean;
  /** Without GST on the bill the buyer's GSTIN goes on no invoice, so it is not asked for. */
  gstCharged: boolean;
  /** The order ships: ask for the number the courier will call. */
  deliveryPhone: boolean;
}

/**
 * Contact, billing and GST as compact rows, each opening its sheet — on the pod,
 * product and gift card checkouts. mWeb twin: checkout-page/CheckoutDetailRows.
 */
export function CheckoutDetailRows({
  control,
  mainAddress,
  contact,
  contactLoading,
  addressRequired,
  gstCharged,
  deliveryPhone,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const sheets = useDetailSheets(control);
  const subtitles = useDetailSubtitles({ control, contact, contactLoading, deliveryPhone });
  const sameAsMain = useWatch({ control, name: 'same_as_main' });
  const titles = {
    contact: t('mweb.checkout.contactDetails'),
    billing: t('mweb.checkout.billingAddress'),
    gst: t('mweb.checkout.gstDetails'),
  };
  const row = (sheet: DetailSheet, icon: SummaryNavRowProps['icon']) => (
    <SummaryNavRow
      testID={`checkout-row-${sheet}`}
      icon={icon}
      title={titles[sheet]}
      subtitle={subtitles[sheet]}
      error={sheets.errors[sheet]}
      onPress={() => sheets.openSheet(sheet)}
    />
  );
  const sheetProps = (sheet: DetailSheet) => ({
    id: sheet,
    open: sheets.open === sheet,
    title: titles[sheet],
    onClose: sheets.close,
  });

  return (
    <FieldFocusContext.Provider value={sheets.focus}>
      <RowCard testID="checkout-contact-fields">
        {row('contact', 'person')}
        {row('billing', 'location-on')}
        {gstCharged ? row('gst', 'receipt-long') : null}
      </RowCard>
      <CheckoutSheet {...sheetProps('contact')}>
        {sheets.readOnlyError ? (
          <Text testID="checkout-contact-error" role="alert" fontSize={13} color="$danger">
            {sheets.readOnlyError}
          </Text>
        ) : null}
        <CheckoutContactFields
          control={control}
          contact={contact}
          loading={contactLoading}
          askEmail={contact !== null && !contact.email}
          askDeliveryPhone={deliveryPhone}
          hideTitle
        />
      </CheckoutSheet>
      <CheckoutSheet {...sheetProps('billing')}>
        <BillingBody
          control={control}
          mainAddress={mainAddress}
          sameAsMain={sameAsMain}
          addressRequired={addressRequired}
        />
      </CheckoutSheet>
      {gstCharged ? (
        <CheckoutSheet {...sheetProps('gst')}>
          <GstBody control={control} />
        </CheckoutSheet>
      ) : null}
    </FieldFocusContext.Provider>
  );
}
