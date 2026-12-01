import { useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Grid } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { FormActionsRow } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { DIMENSION_HELP, DIMENSION_LABEL } from '../copy';
import { WEIGHT_MAX } from '../limits';
import { DIMENSIONS } from '../types';
import { useBaseline } from '../useBaseline';
import { toWeightRows, toWeightValues, weightsSchema, type WeightOutput, type WeightsFormProps, type WeightValues } from './settings.types';

/** What each dimension counts for in a score; 0 leaves it out. */
export default function WeightsForm({ weights, readOnly, busy, onSubmit }: Readonly<WeightsFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => weightsSchema(t), [t]);
  const { control, handleSubmit, formState, reset } = useForm<WeightValues, unknown, WeightOutput>({
    defaultValues: toWeightValues(weights),
    resolver: zodResolver(schema) as unknown as Resolver<WeightValues, unknown, WeightOutput>,
    mode: 'onChange',
  });
  const { isValid, isDirty } = formState;

  useBaseline(toWeightValues(weights), reset);

  const submit = handleSubmit(async (values) => {
    await onSubmit(toWeightRows(values));
  });

  return (
    <form noValidate onSubmit={submit} aria-label={t('marketing.competitors.settings.weightsLabel')} data-testid="competitor-weights-form">
      <Grid container spacing={2}>
        {DIMENSIONS.map((key) => (
          <Grid key={key} size={{ xs: 12, sm: 6, lg: 3 }}>
            <RhfTextField
              control={control}
              name={key}
              type="number"
              label={t(DIMENSION_LABEL[key])}
              hint={t(DIMENSION_HELP[key])}
              disabled={readOnly || busy}
              slotProps={{ htmlInput: { min: 0, max: WEIGHT_MAX, step: 1 } }}
            />
          </Grid>
        ))}
        {!readOnly && <FormActionsRow busy={busy} disabled={!isValid || !isDirty} submitLabel={t('shell.common.save')} />}
      </Grid>
    </form>
  );
}
