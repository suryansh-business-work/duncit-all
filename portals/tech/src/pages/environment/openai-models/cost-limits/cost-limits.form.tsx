import { useEffect, useMemo } from 'react';
import { useForm, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import Grid from '@mui/material/Grid';
import SaveIcon from '@mui/icons-material/Save';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/app-settings';
import { LIMIT_BOUNDS, makeCostLimitsSchema, type CostLimitsValues } from './cost-limits.types';

interface Props {
  values: CostLimitsValues;
  saving: boolean;
  onSubmit: (values: CostLimitsValues) => void;
}

const PRICE_INPUT = { htmlInput: { min: LIMIT_BOUNDS.price.min, max: LIMIT_BOUNDS.price.max, step: 'any', inputMode: 'decimal' } } as const;
const DAYS_INPUT = { htmlInput: { min: LIMIT_BOUNDS.days.min, max: LIMIT_BOUNDS.days.max, inputMode: 'numeric' } } as const;

/** From which price a model is marked high cost, and how early its closing is warned about. */
export default function CostLimitsForm({ values, saving, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeCostLimitsSchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<CostLimitsValues, unknown, CostLimitsValues>({
    resolver: zodResolver(schema) as unknown as Resolver<CostLimitsValues, unknown, CostLimitsValues>,
    defaultValues: values,
    mode: 'all',
  });
  useEffect(() => reset(values), [values, reset]);

  return (
    <form noValidate onSubmit={handleSubmit(onSubmit)} data-testid="openai-cost-limits-form">
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, md: 4 }}>
          <RhfTextField control={control} name="high_input_per_1m" type="number" required label={t('tech.openAiModels.limits.input')} hint={t('tech.openAiModels.limits.inputHint')} slotProps={PRICE_INPUT} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <RhfTextField control={control} name="high_output_per_1m" type="number" required label={t('tech.openAiModels.limits.output')} hint={t('tech.openAiModels.limits.outputHint')} slotProps={PRICE_INPUT} />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <RhfTextField control={control} name="shutdown_warn_days" type="number" required label={t('tech.openAiModels.limits.days')} hint={t('tech.openAiModels.limits.daysHint')} slotProps={DAYS_INPUT} />
        </Grid>
      </Grid>
      <Stack direction="row" sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton type="submit" variant="contained" startIcon={<SaveIcon />} loading={saving}>
          {t('shell.common.save')}
        </DuncitButton>
      </Stack>
    </form>
  );
}
