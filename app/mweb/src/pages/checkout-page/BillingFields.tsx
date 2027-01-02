import { Controller, useWatch, type Control } from 'react-hook-form';
import { Checkbox, FormControlLabel, Stack, type SxProps, type Theme } from '@mui/material';
import AddressFields, { type AddressFieldNames } from '../../forms/components/AddressFields';
import RhfTextField from '../../forms/components/RhfTextField';
import { useTranslation } from '../../i18n/useTranslation';
import BillingSummary from './BillingSummary';
import type { CheckoutForm } from './queries';
import type { PostalAddressParts } from './checkout';

const ADDRESS_NAMES: AddressFieldNames<CheckoutForm> = {
  line1: 'line1',
  line2: 'line2',
  landmark: 'landmark',
  city: 'city',
  state: 'state',
  pincode: 'pincode',
  country: 'country',
};

interface CheckboxProps {
  control: Control<CheckoutForm>;
  name: 'same_as_main' | 'save_as_main';
  label: string;
  testId: string;
}

/** RHF-bound checkbox — hoisted to module scope (S6478). */
function BillingCheckbox({ control, name, label, testId }: Readonly<CheckboxProps>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <FormControlLabel
          control={
            <Checkbox
              checked={!!field.value}
              onChange={(event) => field.onChange(event.target.checked)}
              data-testid={testId}
              slotProps={{
                input: { 'aria-label': label }
              }}
            />
          }
          label={label}
        />
      )}
    />
  );
}

export interface BillingFieldsProps {
  control: Control<CheckoutForm>;
  fieldSx: SxProps<Theme>;
  mainAddress: PostalAddressParts | null;
  hasMainAddress: boolean;
  /** Deliveries need the address; the pod membership checkout does not. */
  addressRequired: boolean;
}

/**
 * The billing address itself: the "Same as my main address" toggle over a
 * read-only summary or the editable postal-address fields, the optional billing
 * email, and — only when the buyer has no saved main address yet — a "Save this
 * as my main address" checkbox.
 */
export default function BillingFields({ control, fieldSx, mainAddress, hasMainAddress, addressRequired }: Readonly<BillingFieldsProps>) {
  const { t } = useTranslation();
  const sameAsMain = useWatch({ control, name: 'same_as_main' });
  const showEditable = !sameAsMain;

  return (
    <Stack spacing={1.5}>
      {hasMainAddress && (
        <BillingCheckbox
          control={control}
          name="same_as_main"
          label={t('mweb.checkout.sameAsMain')}
          testId="billing-same-as-main"
        />
      )}
      {sameAsMain && mainAddress && <BillingSummary address={mainAddress} />}
      {showEditable && (
        <AddressFields
          control={control}
          names={ADDRESS_NAMES}
          fieldSx={fieldSx}
          required={addressRequired}
          pincodeHint={t('mweb.checkout.pincodeHint')}
        />
      )}
      <RhfTextField control={control} name="billing_email" label={t('mweb.checkout.billingEmail')} autoComplete="email" sx={fieldSx} />
      {!hasMainAddress && (
        <BillingCheckbox
          control={control}
          name="save_as_main"
          label={t('mweb.checkout.saveAsMain')}
          testId="billing-save-as-main"
        />
      )}
    </Stack>
  );
}
