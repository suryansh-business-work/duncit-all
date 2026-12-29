import type { Control } from 'react-hook-form';
import RhfTextField from '../../forms/components/RhfTextField';
import { useTranslation } from '../../i18n/useTranslation';
import type { CheckoutForm } from './queries';

/**
 * The number the courier calls, for an order that ships. Typed here: an account
 * need not carry a phone number, and a parcel cannot go without one. It opens on
 * the saved address's number, or the account's, when there is one.
 */
export default function DeliveryPhoneField({ control }: Readonly<{ control: Control<CheckoutForm> }>) {
  const { t } = useTranslation();

  return (
    <RhfTextField
      control={control}
      name="delivery_phone"
      type="tel"
      label={t('mweb.checkout.deliveryPhone')}
      hint={t('mweb.checkout.deliveryPhoneHint')}
      autoComplete="tel"
      required
      size="small"
      data-testid="checkout-delivery-phone"
    />
  );
}
