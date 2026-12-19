import { Controller, type Control, type FieldPathByValue, type FieldValues } from 'react-hook-form';
import { Chip, Stack, TextField } from '@mui/material';
import { NEARBY_RADIUS } from '@duncit/forms/schemas';
import { useTranslation } from '../i18n';

interface Props<T extends FieldValues> {
  control: Control<T>;
  name: FieldPathByValue<T, number>;
  label: string;
}

/** Any radius the server takes: a common one in one press, or typed in kilometres. */
export default function RadiusField<T extends FieldValues>({ control, name, label }: Readonly<Props<T>>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { ref, value, onChange, ...field }, fieldState: { error } }) => (
        <Stack spacing={1}>
          <TextField
            {...field}
            inputRef={ref}
            label={label}
            type="number"
            size="small"
            value={Number.isNaN(value) ? '' : value}
            onChange={(event) => onChange(event.target.value === '' ? Number.NaN : Number(event.target.value))}
            error={Boolean(error)}
            helperText={error?.message}
            slotProps={{ htmlInput: { min: NEARBY_RADIUS.min, max: NEARBY_RADIUS.max, step: NEARBY_RADIUS.step, 'data-testid': 'nearby-radius' } }}
            sx={{ maxWidth: (theme) => theme.spacing(28) }}
          />
          <Stack direction="row" role="group" aria-label={t('strategic.nearby.radiusPresets')} sx={{ flexWrap: 'wrap', gap: 1 }}>
            {NEARBY_RADIUS.marks.map((km) => (
              <Chip
                key={km}
                size="small"
                label={t('strategic.units.km', { vars: { km } })}
                aria-pressed={value === km}
                color={value === km ? 'primary' : 'default'}
                variant={value === km ? 'filled' : 'outlined'}
                onClick={() => onChange(km)}
                data-testid={`nearby-radius-${km}`}
              />
            ))}
          </Stack>
        </Stack>
      )}
    />
  );
}
