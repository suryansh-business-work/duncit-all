import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useStrategicTranslation, type StrategicT } from '@duncit/strategic-network';
import { strategicFactorLabel } from '@duncit/utils';
import { WEIGHT_FIELDS, weightsTotal, type WeightsFormValues } from './weights.types';

interface Props {
  initialValues: WeightsFormValues;
  onSubmit: (values: WeightsFormValues) => Promise<void>;
}

const FULL = 100;

const buildWeightsSchema = (t: StrategicT) => {
  const weight = z.string().refine((text) => text.trim() !== '' && Number(text) >= 0 && Number(text) <= FULL, t('strategic.weights.range'));
  return z.object({ category: weight, proximity: weight, events: weight, pricing: weight, capacity: weight, contact: weight });
};

/** How much each part of the compatibility score counts. Nothing is saved until they add up to 100. */
export default function WeightsForm({ initialValues, onSubmit }: Readonly<Props>) {
  const { t } = useStrategicTranslation();
  const { control, handleSubmit } = useForm<WeightsFormValues>({ defaultValues: initialValues, resolver: zodResolver(buildWeightsSchema(t)), mode: 'onTouched' });
  const total = weightsTotal({ ...initialValues, ...useWatch({ control }) });
  const submit = handleSubmit(onSubmit);
  return (
    <Stack component="form" noValidate onSubmit={submit} spacing={1.5}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('strategic.weights.hint')}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, columnGap: 2 }}>
        {WEIGHT_FIELDS.map((field) => (
          <RhfTextField
            key={field}
            control={control}
            name={field}
            type="number"
            label={strategicFactorLabel(t, field)}
            slotProps={{ htmlInput: { min: 0, max: FULL, 'data-testid': `weight-${field}` } }}
          />
        ))}
      </Box>
      <Typography variant="subtitle2" role="status" data-testid="weights-total">
        {t('strategic.weights.total', { vars: { total } })}
      </Typography>
      {total === FULL ? null : <Alert severity="warning">{t('strategic.weights.mustTotal')}</Alert>}
      <DuncitButton variant="contained" disabled={total !== FULL} onClick={() => submit()} data-testid="weights-save" sx={{ alignSelf: 'flex-start' }}>
        {t('strategic.weights.save')}
      </DuncitButton>
    </Stack>
  );
}
