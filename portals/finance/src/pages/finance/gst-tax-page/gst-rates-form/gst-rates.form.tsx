import { useEffect, useMemo } from 'react';
import { useForm, useWatch, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack, Typography } from '@mui/material';
import { RhfSwitch, RhfTextField } from '@duncit/forms';
import { makeGstRatesSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import WithInfo from '../../../../components/WithInfo';
import SaveRow from '../SaveRow';
import RateRow from './RateRow';
import type { GstRatesFormProps, GstRatesOutput, GstRatesValues } from './gst-rates.types';

/** The switch and rate of every payment type, and the slabs a rate is checked against. */
export default function GstRatesForm({ values, notApplied, busy, errorMessage, onSubmit }: Readonly<GstRatesFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeGstRatesSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<GstRatesValues, unknown, GstRatesOutput>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as Resolver<GstRatesValues, unknown, GstRatesOutput>,
    mode: 'onBlur',
  });

  useEffect(() => {
    reset(values);
  }, [values, reset]);

  const slabs = t('finance.gstSetup.rates.slabs');
  const gstOnTop = useWatch({ control, name: 'commission_gst_on_top' });

  return (
    <form noValidate onSubmit={handleSubmit((output) => onSubmit(output))} aria-label={t('finance.gstSetup.rates.formLabel')}>
      <Stack spacing={3} sx={{ maxWidth: 720 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('finance.gstSetup.rates.intro')}
        </Typography>
        {values.types.map((row, index) => (
          <RateRow key={row.type} control={control} index={index} type={row.type} applied={!notApplied.includes(row.type)} />
        ))}
        <RhfTextField
          control={control}
          name="commission_sac"
          label={t('finance.gstSetup.rates.commissionSac')}
          hint={t('finance.gstSetup.rates.commissionSacHint')}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        />
        <RhfSwitch
          control={control}
          name="commission_gst_on_top"
          label={t('finance.gstSetup.rates.commissionGstOnTop')}
          hint={t('finance.gstSetup.rates.commissionGstOnTopHint')}
        />
        {gstOnTop && <Alert severity="warning">{t('finance.gstSetup.rates.commissionGstOnTopWarning')}</Alert>}
        <WithInfo info={t('finance.gstSetup.rates.slabsInfo')} label={t('finance.gstSetup.infoLabel', { vars: { field: slabs } })}>
          <RhfTextField control={control} name="valid_slabs" label={slabs} hint={t('finance.gstSetup.rates.slabsHint')} />
        </WithInfo>
        <SaveRow busy={busy} dirty={formState.isDirty} errorMessage={errorMessage} />
      </Stack>
    </form>
  );
}
