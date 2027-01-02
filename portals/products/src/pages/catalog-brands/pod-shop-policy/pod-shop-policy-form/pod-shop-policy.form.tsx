import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Box, MenuItem, Stack } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { RETURN_WINDOW_MAX_DAYS } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { CHOICES, makePodShopPolicySchema, type PodShopPolicyFormValues } from './pod-shop-policy.types';

const RETURN_LABELS = {
  default: 'products.podShopPolicy.returnsNotSet',
  yes: 'products.podShopPolicy.returnsYes',
  no: 'products.podShopPolicy.returnsNo',
};
const COMMISSION_LABELS = {
  default: 'products.podShopPolicy.commissionNotSet',
  yes: 'products.podShopPolicy.commissionReturned',
  no: 'products.podShopPolicy.commissionKept',
};

interface Props {
  initialValues: PodShopPolicyFormValues;
  saving?: boolean;
  onSubmit: (values: PodShopPolicyFormValues) => Promise<void> | void;
}

export function PodShopPolicyForm({ initialValues, saving = false, onSubmit }: Readonly<Props>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makePodShopPolicySchema(t), [t]);
  const { control, handleSubmit, reset } = useForm<PodShopPolicyFormValues>({
    defaultValues: initialValues,
    resolver: zodResolver(schema),
    mode: 'onTouched',
  });
  useEffect(() => {
    reset(initialValues);
  }, [initialValues, reset]);
  const returns = useWatch({ control, name: 'returns' });

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={handleSubmit(onSubmit)}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, columnGap: 2, rowGap: 1 }}>
        <RhfTextField select control={control} name="returns" label={t('products.podShopPolicy.returns')} hint={t('products.podShopPolicy.returnsHint')}>
          {CHOICES.map((choice) => (
            <MenuItem key={choice} value={choice}>
              {t(RETURN_LABELS[choice])}
            </MenuItem>
          ))}
        </RhfTextField>
        <RhfTextField
          control={control}
          name="return_window_days"
          label={t('products.podShopPolicy.days')}
          hint={t('products.podShopPolicy.daysHint', { vars: { max: RETURN_WINDOW_MAX_DAYS } })}
          disabled={returns !== 'yes'}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }}
        />
        <RhfTextField
          control={control}
          name="delivery_fee"
          label={t('products.podShopPolicy.fee')}
          hint={t('products.podShopPolicy.feeHint')}
          slotProps={{ htmlInput: { inputMode: 'decimal' } }}
        />
        <RhfTextField
          control={control}
          name="free_delivery_min"
          label={t('products.podShopPolicy.freeMin')}
          hint={t('products.podShopPolicy.freeMinHint')}
          slotProps={{ htmlInput: { inputMode: 'decimal' } }}
        />
        <RhfTextField select control={control} name="commission" label={t('products.podShopPolicy.commission')} hint={t('products.podShopPolicy.commissionHint')}>
          {CHOICES.map((choice) => (
            <MenuItem key={choice} value={choice}>
              {t(COMMISSION_LABELS[choice])}
            </MenuItem>
          ))}
        </RhfTextField>
        <RhfTextField
          control={control}
          name="customer_care_phone"
          label={t('products.podShopPolicy.phone')}
          hint={t('products.podShopPolicy.phoneHint')}
          slotProps={{ htmlInput: { inputMode: 'tel' } }}
        />
        <RhfTextField
          control={control}
          name="customer_care_email"
          label={t('products.podShopPolicy.email')}
          hint={t('products.podShopPolicy.emailHint')}
          slotProps={{ htmlInput: { inputMode: 'email' } }}
        />
      </Box>
      <Box>
        <DuncitButton type="submit" variant="contained" loading={saving}>
          {t('products.podShopPolicy.save')}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
