import { useMemo } from 'react';
import { Controller, useForm, type Control } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Divider, Stack, Typography } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { useDateFormat } from '@duncit/app-settings';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import type { InputField } from '../../../lib/types';
import { buildRunSchema, runValues, type RunFormProps, type RunValues } from './run.types';

interface FieldProps {
  input: InputField;
  control: Control<RunValues>;
}

const isReal = (date: Date | null): date is Date => date !== null && !Number.isNaN(date.getTime());

/** A day, kept as 2026-12-01: the steps read it as a text. */
function DayField({ input, control }: Readonly<FieldProps>) {
  const { dayKey } = useDateFormat();
  return (
    <Controller
      control={control}
      name={`values.${input.key}`}
      render={({ field, fieldState }) => (
        <DatePicker
          label={input.label || input.key}
          value={field.value ? new Date(`${String(field.value)}T00:00:00`) : null}
          onChange={(date) => field.onChange(isReal(date) ? dayKey(date) : '')}
          slotProps={{ textField: { fullWidth: true, error: Boolean(fieldState.error), helperText: fieldState.error?.message ?? (input.help || ' ') } }}
        />
      )}
    />
  );
}

function InputRow({ input, control }: Readonly<FieldProps>) {
  const label = input.label || input.key;
  const name = `values.${input.key}` as const;
  const long = input.type === 'LONG_TEXT' || input.type === 'JSON';
  if (input.type === 'BOOLEAN') return <RhfSwitch control={control} name={name} label={label} hint={input.help || undefined} />;
  if (input.type === 'DATE') return <DayField input={input} control={control} />;
  if (input.type === 'SELECT') return <RhfSelect control={control} name={name} label={label} hint={input.help || undefined} options={input.options.map((option) => ({ value: option, label: option }))} />;
  return (
    <RhfTextField
      control={control}
      name={name}
      label={label}
      hint={input.help || undefined}
      required={input.required}
      type={input.type === 'NUMBER' ? 'number' : 'text'}
      multiline={long}
      minRows={long ? 3 : undefined}
    />
  );
}

/** Everything a workflow asks for before it runs (RHF + Zod). */
export default function RunForm({ formId, inputs, onSubmit }: Readonly<RunFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => buildRunSchema(inputs, t), [inputs, t]);
  const { control, handleSubmit } = useForm<RunValues>({ defaultValues: runValues(inputs), resolver: zodResolver(schema) });
  return (
    <Stack component="form" id={formId} noValidate onSubmit={handleSubmit(onSubmit)} spacing={1} sx={{ pt: 1 }} data-testid="workflow-run-form">
      {inputs.length ? null : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('workflows.runDialog.noInputs')}
        </Typography>
      )}
      {inputs.map((input) => (
        <InputRow key={input.key} input={input} control={control} />
      ))}
      <Divider />
      <RhfSwitch control={control} name="test" label={t('workflows.runDialog.test')} />
    </Stack>
  );
}
