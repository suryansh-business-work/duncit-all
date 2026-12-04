import { Controller, type Control } from 'react-hook-form';
import { Chip, FormHelperText, Stack, Typography } from '@mui/material';
import { requiredLabel } from '../../../forms/components/requiredLabel';
import { useTranslation } from '../../../i18n/useTranslation';
import type { VenueTypeCapacityValues } from './type-capacity.types';

interface Props {
  control: Control<VenueTypeCapacityValues>;
  /** The catalogue's types (`venueRegistrationConfig.venue_types`). */
  types: readonly string[];
  /** An approved venue's type is fixed; it is shown, not offered. */
  locked: boolean;
}

/** The venue type — one of the server's types, picked as a chip; read-only once approved. */
export default function VenueTypeField({ control, types, locked }: Readonly<Props>) {
  const { t } = useTranslation();
  const label = t('partners.registerVenuePage.venueType');
  return (
    <Controller
      control={control}
      name="venue_type"
      render={({ field, fieldState }) => (
        <Stack spacing={0.75}>
          <Typography variant="subtitle2" component="p" id="venue-type-label" sx={{ fontWeight: 700 }}>
            {requiredLabel(label, true)}
          </Typography>
          {locked ? (
            <Typography variant="body1" sx={{ fontWeight: 600 }} data-testid="venue-type-locked">
              {field.value}
            </Typography>
          ) : (
            <Stack direction="row" role="radiogroup" aria-labelledby="venue-type-label" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
              {types.map((type) => {
                const selected = field.value === type;
                return (
                  <Chip
                    key={type}
                    role="radio"
                    aria-checked={selected}
                    label={type}
                    color={selected ? 'primary' : 'default'}
                    variant={selected ? 'filled' : 'outlined'}
                    onClick={() => field.onChange(type)}
                    data-testid={`venue-type-${type}`}
                  />
                );
              })}
            </Stack>
          )}
          {fieldState.error?.message && (
            <FormHelperText error data-testid="venue-type-error">
              {fieldState.error.message}
            </FormHelperText>
          )}
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {locked ? t('partners.venueSetup.venueTypeLockedHint') : t('partners.venueSetup.venueTypeHint')}
          </Typography>
        </Stack>
      )}
    />
  );
}
