import { type Control, type FieldValues, type Path } from 'react-hook-form';
import { Stack, type SxProps, type Theme } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import RhfTextField from './RhfTextField';

/** Maps each postal-address part to a typed field name on the parent form. */
export interface AddressFieldNames<T extends FieldValues> {
  line1: Path<T>;
  line2: Path<T>;
  landmark: Path<T>;
  city: Path<T>;
  state: Path<T>;
  pincode: Path<T>;
  country: Path<T>;
}

interface Props<T extends FieldValues> {
  control: Control<T>;
  names: AddressFieldNames<T>;
  fieldSx?: SxProps<Theme>;
  size?: 'small' | 'medium';
  /** Shrink the labels (used by the compact account form). */
  shrinkLabels?: boolean;
  /** Show the required asterisk on line1/city/state/pincode (checkout). */
  required?: boolean;
  /** Format hint under the pincode field (varies by form's pincode rule). */
  pincodeHint?: string;
  /** City and pincode side by side even on a phone, with state below (a short dialog form). */
  pairCityPincode?: boolean;
}

const PINCODE_INPUT = { inputMode: 'numeric' as const, maxLength: 10 };

/**
 * RHF-connected postal-address inputs (line1/line2/landmark/city/state/pincode/
 * country) reused by both the checkout billing section and the account "Main
 * address" section. The parent owns the field names via `names` so it works with
 * any form shape without clashing with sibling fields.
 */
export default function AddressFields<T extends FieldValues>({
  control,
  names,
  fieldSx,
  size = 'medium',
  shrinkLabels,
  required = false,
  pincodeHint,
  pairCityPincode,
}: Readonly<Props<T>>) {
  const { t } = useTranslation();
  const labelProps = shrinkLabels ? { shrink: true } : undefined;
  const city = (
    <RhfTextField control={control} name={names.city} label={t('mweb.address.city')} required={required} autoComplete="address-level2" size={size} sx={fieldSx} slotProps={{ inputLabel: labelProps }} />
  );
  const state = (
    <RhfTextField control={control} name={names.state} label={t('mweb.address.state')} required={required} autoComplete="address-level1" size={size} sx={fieldSx} slotProps={{ inputLabel: labelProps }} />
  );
  const pincode = (
    <RhfTextField control={control} name={names.pincode} label={t('mweb.address.pincode')} required={required} autoComplete="postal-code" hint={pincodeHint} size={size} sx={fieldSx} slotProps={{ inputLabel: labelProps, htmlInput: PINCODE_INPUT }} />
  );
  const country = (
    <RhfTextField control={control} name={names.country} label={t('mweb.address.country')} autoComplete="country-name" size={size} sx={fieldSx} slotProps={{ inputLabel: labelProps }} />
  );
  return (
    <Stack data-testid="address-fields" spacing={1.5}>
      {/* autoComplete names each part's purpose, so autofill and assistive tech
          can fill a postal address in one step (WCAG 1.3.5). */}
      <RhfTextField control={control} name={names.line1} label={t('mweb.address.line1')} required={required} autoComplete="address-line1" size={size} sx={fieldSx} slotProps={{ inputLabel: labelProps }} />
      <RhfTextField control={control} name={names.line2} label={t('mweb.address.line2')} autoComplete="address-line2" size={size} sx={fieldSx} slotProps={{ inputLabel: labelProps }} />
      <RhfTextField control={control} name={names.landmark} label={t('mweb.address.landmark')} autoComplete="address-line3" size={size} sx={fieldSx} slotProps={{ inputLabel: labelProps }} />
      {pairCityPincode ? (
        <>
          <Stack direction="row" spacing={1.5} data-testid="address-city-pincode" sx={{ '& > *': { flex: 1, minWidth: 0 } }}>
            {city}
            {pincode}
          </Stack>
          {state}
          {country}
        </>
      ) : (
        <>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            {city}
            {state}
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            {pincode}
            {country}
          </Stack>
        </>
      )}
    </Stack>
  );
}
