import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, parseISO } from 'date-fns';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import {
  makeDarkPatternAuditSchema,
  type AuditTranslate,
  type DarkPatternAudit,
  type DarkPatternAuditInput,
  type DarkPatternAuditKeys,
  type DarkPatternAuditValues,
} from './dark-pattern-audit.types';

export interface DarkPatternAuditFormProps {
  t: AuditTranslate;
  keys: DarkPatternAuditKeys;
  saved: DarkPatternAudit;
  saving: boolean;
  onSubmit: (input: DarkPatternAuditInput) => Promise<unknown>;
}

const toValues = (saved: DarkPatternAudit): DarkPatternAuditValues => ({
  audited_on: saved.audited_on ? parseISO(saved.audited_on) : null,
  certified_by: saved.certified_by,
});

/** The day a business was checked for dark patterns and who signs for it; publishing shows the certificate. */
export default function DarkPatternAuditForm({ t, keys, saved, saving, onSubmit }: Readonly<DarkPatternAuditFormProps>) {
  const values = useMemo(() => toValues(saved), [saved]);
  const schema = useMemo(() => makeDarkPatternAuditSchema(t, keys), [t, keys]);
  const { control, handleSubmit } = useForm<DarkPatternAuditValues>({
    resolver: zodResolver(schema),
    values,
    mode: 'onTouched',
  });
  const submit = handleSubmit((input) =>
    // The schema has already refused a blank day.
    onSubmit({ audited_on: format(input.audited_on as Date, 'yyyy-MM-dd'), certified_by: input.certified_by.trim() }),
  );
  return (
    <Stack component="form" spacing={2} noValidate onSubmit={submit} data-testid="audit-certificate-form">
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t(keys.hint)}
      </Typography>
      {saved.audited_on && (
        <Alert severity={saved.current ? 'success' : 'warning'}>{t(saved.current ? keys.current : keys.expired)}</Alert>
      )}
      <Controller
        control={control}
        name="audited_on"
        render={({ field, fieldState }) => (
          <DatePicker
            label={t(keys.auditedOn)}
            value={field.value}
            onChange={field.onChange}
            disableFuture
            slotProps={{
              textField: {
                fullWidth: true,
                required: true,
                onBlur: field.onBlur,
                error: Boolean(fieldState.error),
                helperText: fieldState.error?.message ?? ' ',
              },
            }}
          />
        )}
      />
      <RhfTextField control={control} name="certified_by" label={t(keys.certifiedBy)} hint={t(keys.certifiedByHint)} />
      <DuncitButton type="submit" variant="contained" loading={saving} sx={{ alignSelf: 'flex-start' }}>
        {t(keys.save)}
      </DuncitButton>
    </Stack>
  );
}
