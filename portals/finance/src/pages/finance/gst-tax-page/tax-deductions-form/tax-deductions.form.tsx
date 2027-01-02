import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Divider, Stack, Typography } from '@mui/material';
import { RhfSelect, RhfTextField } from '@duncit/forms';
import { TAX_HOST_BASE_OPTIONS, makeTaxDeductionSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import SaveRow from '../SaveRow';
import TcsFields from './TcsFields';
import TdsFields from './TdsFields';
import type { TaxDeductionFormProps, TaxDeductionOutput, TaxDeductionValues } from './tax-deductions.types';

/** The TDS and TCS rules, and who confirmed them. Both switches start off. */
export default function TaxDeductionForm({ values, busy, errorMessage, onSubmit }: Readonly<TaxDeductionFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeTaxDeductionSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<TaxDeductionValues, unknown, TaxDeductionOutput>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as Resolver<TaxDeductionValues, unknown, TaxDeductionOutput>,
    mode: 'onBlur',
  });

  useEffect(() => {
    reset(values);
  }, [values, reset]);

  const bases = TAX_HOST_BASE_OPTIONS.map((value) => ({ value, label: t(`finance.taxDeductions.hostBase.${value}`) }));

  return (
    <form noValidate onSubmit={handleSubmit((output) => onSubmit(output))} aria-label={t('finance.taxDeductions.formLabel')}>
      <Stack spacing={3} sx={{ maxWidth: 720 }} divider={<Divider />}>
        <TdsFields control={control} />
        <TcsFields control={control} />
        <Stack spacing={2}>
          <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>
            {t('finance.taxDeductions.basis.title')}
          </Typography>
          <RhfSelect
            control={control}
            name="host_base"
            options={bases}
            label={t('finance.taxDeductions.hostBase.label')}
            hint={t('finance.taxDeductions.hostBase.hint')}
          />
          <RhfTextField
            control={control}
            name="ca_confirmation"
            label={t('finance.taxDeductions.confirmation.label')}
            hint={t('finance.taxDeductions.confirmation.hint')}
          />
          <SaveRow busy={busy} dirty={formState.isDirty} errorMessage={errorMessage} />
        </Stack>
      </Stack>
    </form>
  );
}
