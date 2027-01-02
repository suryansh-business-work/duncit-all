import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { makeGstBusinessSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import WithInfo from '../../../../components/WithInfo';
import SaveRow from '../SaveRow';
import type { BusinessDetailsFormProps, GstBusinessOutput, GstBusinessValues } from './business-details.types';

const FIELDS = [
  { name: 'legal_name', key: 'legalName', maxLength: 200, rows: 1 },
  { name: 'gstin', key: 'gstin', maxLength: 15, rows: 1 },
  { name: 'tan', key: 'tan', maxLength: 10, rows: 1 },
  { name: 'address', key: 'address', maxLength: 500, rows: 3 },
] as const;

/** Duncit's legal name, GSTIN, TAN and address. Every one may be left empty. */
export default function BusinessDetailsForm({ values, busy, errorMessage, onSubmit }: Readonly<BusinessDetailsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeGstBusinessSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<GstBusinessValues, unknown, GstBusinessOutput>({
    defaultValues: values,
    resolver: zodResolver(schema),
    mode: 'onBlur',
  });

  useEffect(() => {
    reset(values);
  }, [values, reset]);

  return (
    <form noValidate onSubmit={handleSubmit((output) => onSubmit(output))} aria-label={t('finance.gstSetup.business.formLabel')}>
      <Stack spacing={2} sx={{ maxWidth: 560 }}>
        {FIELDS.map(({ name, key, maxLength, rows }) => {
          const label = t(`finance.gstSetup.business.${key}`);
          return (
            <WithInfo key={name} info={t(`finance.gstSetup.business.${key}Info`)} label={t('finance.gstSetup.infoLabel', { vars: { field: label } })}>
              <RhfTextField
                control={control}
                name={name}
                label={label}
                hint={t(`finance.gstSetup.business.${key}Hint`)}
                multiline={rows > 1}
                minRows={rows}
                slotProps={{ htmlInput: { maxLength, spellCheck: false } }}
              />
            </WithInfo>
          );
        })}
        <SaveRow busy={busy} dirty={formState.isDirty} errorMessage={errorMessage} />
      </Stack>
    </form>
  );
}
