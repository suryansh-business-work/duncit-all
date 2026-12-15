import { Controller, useForm, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, TextField } from '@mui/material';
import FilterListIcon from '@mui/icons-material/FilterList';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { makeNumberFilterSchema, NO_NUMBER_FILTER, type NumberFilterValues } from './number-filter.types';

interface FieldProps {
  control: Control<NumberFilterValues>;
  name: keyof NumberFilterValues;
  label: string;
}

function NumberField({ control, name, label }: Readonly<FieldProps>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TextField
          {...field}
          size="small"
          type="tel"
          label={label}
          autoComplete="off"
          error={!!fieldState.error}
          helperText={fieldState.error?.message ?? t('tech.calls.numberFilterHint')}
        />
      )}
    />
  );
}

interface Props {
  initial: NumberFilterValues;
  onSubmit: (values: NumberFilterValues) => void;
}

/** Narrows Vobiz's call records to one caller and/or one callee number, asked of Vobiz itself. */
export default function NumberFilterForm({ initial, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, handleSubmit, reset } = useForm<NumberFilterValues, unknown, NumberFilterValues>({
    defaultValues: initial,
    resolver: zodResolver(makeNumberFilterSchema(t)) as unknown as Resolver<NumberFilterValues, unknown, NumberFilterValues>,
    mode: 'onChange',
  });
  const clear = () => {
    reset(NO_NUMBER_FILTER);
    onSubmit(NO_NUMBER_FILTER);
  };

  return (
    <Stack
      component="form"
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1.5}
      sx={{ alignItems: { sm: 'flex-start' } }}
      data-testid="vobiz-number-filter"
    >
      <NumberField control={control} name="from" label={t('tech.calls.fromNumberFilter')} />
      <NumberField control={control} name="to" label={t('tech.calls.toNumberFilter')} />
      <DuncitButton type="submit" variant="contained" startIcon={<FilterListIcon />} sx={{ mt: { sm: 0.25 } }}>
        {t('tech.calls.applyNumbers')}
      </DuncitButton>
      <DuncitButton variant="text" onClick={clear} sx={{ mt: { sm: 0.25 } }}>
        {t('tech.calls.clearNumbers')}
      </DuncitButton>
    </Stack>
  );
}
