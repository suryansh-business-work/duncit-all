import { useMemo } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { format, parseISO } from 'date-fns';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { makeAuditCertificateSchema, type AuditCertificateValues, type DarkPatternAudit } from './audit-certificate.types';

interface AuditCertificateFormProps {
  saved: DarkPatternAudit;
  saving: boolean;
  onSubmit: (input: { audited_on: string; certified_by: string }) => Promise<unknown>;
}

const toValues = (saved: DarkPatternAudit): AuditCertificateValues => ({
  audited_on: saved.audited_on ? parseISO(saved.audited_on) : null,
  certified_by: saved.certified_by,
});

/** The day the store was checked for dark patterns and who signs for it; publishing puts the certificate on the store. */
export default function AuditCertificateForm({ saved, saving, onSubmit }: Readonly<AuditCertificateFormProps>) {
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
      <Typography variant="body2" color="text.secondary">
        {t('ecommPortal.legalDetails.auditHint')}
      </Typography>
      {saved.audited_on && (
        <Alert severity={saved.current ? 'success' : 'warning'}>
          {t(saved.current ? 'ecommPortal.legalDetails.auditCurrent' : 'ecommPortal.legalDetails.auditExpired')}
        </Alert>
      )}
      <Controller
        control={control}
        name="audited_on"
        render={({ field, fieldState }) => (
          <DatePicker
            label={t('ecommPortal.legalDetails.auditedOn')}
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
      <RhfTextField control={control} name="certified_by" label={t('ecommPortal.legalDetails.certifiedBy')} hint={t('ecommPortal.legalDetails.certifiedByHint')} />
      <Button type="submit" variant="contained" disabled={saving} sx={{ alignSelf: 'flex-start' }}>
        {t('ecommPortal.legalDetails.auditSave')}
      </Button>
    </Stack>
  );
}
