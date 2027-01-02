import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { makeSpecifiedPremisesSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import SaveRow from '../SaveRow';
import type {
  SpecifiedPremisesFormProps,
  SpecifiedPremisesOutput,
  SpecifiedPremisesValues,
} from './specified-premises.types';

/** The room rate above which a hotel venue is specified premises, and what its food is billed at. */
export default function SpecifiedPremisesForm({ values, busy, errorMessage, onSubmit }: Readonly<SpecifiedPremisesFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeSpecifiedPremisesSchema(t), [t]);
  const { control, handleSubmit, reset, formState } = useForm<SpecifiedPremisesValues, unknown, SpecifiedPremisesOutput>({
    defaultValues: values,
    resolver: zodResolver(schema) as unknown as Resolver<SpecifiedPremisesValues, unknown, SpecifiedPremisesOutput>,
    mode: 'onBlur',
  });

  useEffect(() => {
    reset(values);
  }, [values, reset]);

  return (
    <form
      noValidate
      onSubmit={handleSubmit((output) => onSubmit(output))}
      aria-label={t('finance.gstSetup.premises.title')}
    >
      <Stack spacing={2} sx={{ maxWidth: 720 }}>
        <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>
          {t('finance.gstSetup.premises.title')}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('finance.gstSetup.premises.intro')}
        </Typography>
        <RhfTextField
          control={control}
          name="tariff_threshold"
          type="number"
          label={t('finance.gstSetup.premises.threshold')}
          hint={t('finance.gstSetup.premises.thresholdHint')}
        />
        <RhfTextField
          control={control}
          name="restaurant_rate"
          type="number"
          label={t('finance.gstSetup.premises.rate')}
          hint={t('finance.gstSetup.premises.rateHint')}
        />
        <SaveRow busy={busy} dirty={formState.isDirty} errorMessage={errorMessage} />
      </Stack>
    </form>
  );
}
