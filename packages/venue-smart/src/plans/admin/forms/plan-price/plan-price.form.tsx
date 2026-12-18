import { useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { usePlanCopy } from '../../../copy';
import { makePlanPriceSchema, planPriceDefaults, type PlanPriceValues } from './plan-price.types';

interface Props {
  pricePaise: number;
  onSubmit: (values: PlanPriceValues) => Promise<void>;
  onCancel: () => void;
}

/** A plan's yearly price in whole rupees. */
export function PlanPriceForm({ pricePaise, onSubmit, onCancel }: Readonly<Props>) {
  const { t } = usePlanCopy();
  const schema = useMemo(() => makePlanPriceSchema(t), [t]);
  const { control, handleSubmit, formState } = useForm<PlanPriceValues>({ resolver: zodResolver(schema), defaultValues: planPriceDefaults(pricePaise) });
  return (
    <Stack component="form" spacing={2} noValidate onSubmit={handleSubmit(onSubmit)} data-testid="plan-price-form">
      <RhfTextField control={control} name="price" label={t('venuePlans.console.priceLabel')} hint={t('venuePlans.console.pricesHint')} slotProps={{ htmlInput: { inputMode: 'numeric' } }} />
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <DuncitButton onClick={onCancel} disabled={formState.isSubmitting}>
          {t('venuePlans.actions.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" variant="contained" disabled={formState.isSubmitting} data-testid="plan-price-submit">
          {t('venuePlans.console.priceSave')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}
