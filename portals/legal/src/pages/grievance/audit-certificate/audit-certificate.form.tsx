import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, parseISO } from 'date-fns';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import {
  makeAuditCertificateSchema,
  type AuditCertificateInput,
  type AuditCertificateValues,
  type DarkPatternAudit,
} from './audit-certificate.types';

interface Props {
  saved: DarkPatternAudit;
  saving: boolean;
  onSubmit: (input: AuditCertificateInput) => Promise<unknown>;
}

const toValues = (saved: DarkPatternAudit): AuditCertificateValues => ({
  audited_on: saved.audited_on ? parseISO(saved.audited_on) : null,
  certified_by: saved.certified_by,
});

/** The day Duncit was checked for dark patterns and who signs for it; publishing shows the certificate in the apps. */
export default function AuditCertificateForm({ saved, saving, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const values = useMemo(() => toValues(saved), [saved]);
  const schema = useMemo(() => makeAuditCertificateSchema(t), [t]);
  const { control, handleSubmit } = useForm<AuditCertificateValues>({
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
        {t('legal.audit.hint')}
      </Typography>
      {saved.audited_on && (
        <Alert severity={saved.current ? 'success' : 'warning'}>
          {t(saved.current ? 'legal.audit.current' : 'legal.audit.expired')}
        </Alert>
      )}
      <Controller
        control={control}
        name="audited_on"
        render={({ field, fieldState }) => (
          <DatePicker
            label={t('legal.audit.auditedOn')}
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
      <RhfTextField
        control={control}
        name="certified_by"
        label={t('legal.audit.certifiedBy')}
        hint={t('legal.audit.certifiedByHint')}
      />
      <DuncitButton type="submit" variant="contained" loading={saving} sx={{ alignSelf: 'flex-start' }}>
        {t('legal.audit.save')}
      </DuncitButton>
    </Stack>
  );
}
