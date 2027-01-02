import { Controller, useWatch, type Control } from 'react-hook-form';
import { FormControlLabel, Stack, Switch, type SxProps, type Theme } from '@mui/material';
import RhfTextField from '../../forms/components/RhfTextField';
import { useTranslation } from '../../i18n/useTranslation';
import type { CheckoutForm } from './queries';

export interface GstFieldsProps {
  control: Control<CheckoutForm>;
  fieldSx: SxProps<Theme>;
}

/** A switch bound to `has_gstin` reveals the GSTIN input for buyers who need a
 * business invoice; when off the field is hidden and no GSTIN is sent on pay. */
export default function GstFields({ control, fieldSx }: Readonly<GstFieldsProps>) {
  const { t } = useTranslation();
  const hasGstin = useWatch({ control, name: 'has_gstin' });

  return (
    <Stack spacing={1.5}>
      <Controller
        control={control}
        name="has_gstin"
        render={({ field }) => (
          <FormControlLabel
            control={
              <Switch
                data-testid="billing-has-gstin"
                checked={!!field.value}
                onChange={(event) => field.onChange(event.target.checked)}
              />
            }
            label={t('mweb.checkout.hasGstin')}
          />
        )}
      />
      {hasGstin && (
        <RhfTextField
          data-testid="gst-section-gstin"
          control={control}
          name="gstin"
          label={t('mweb.checkout.gstin')}
          hint={t('mweb.checkout.gstinHint')}
          sx={fieldSx}
        />
      )}
    </Stack>
  );
}
