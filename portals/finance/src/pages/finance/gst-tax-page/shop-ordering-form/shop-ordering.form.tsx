import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Stack } from '@mui/material';
import { RhfSwitch } from '@duncit/forms';
import { makeShopOrderingSchema } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import SaveRow from '../SaveRow';
import type { ShopOrderingFormProps, ShopOrderingValues } from './shop-ordering.types';

/** Whether the pod shop waits for Duncit's GSTIN and TAN before it takes orders. */
export default function ShopOrderingForm({ values, open, busy, errorMessage, onSubmit }: Readonly<ShopOrderingFormProps>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeShopOrderingSchema(), []);
  const { control, handleSubmit, reset, formState } = useForm<ShopOrderingValues>({
    defaultValues: values,
    resolver: zodResolver(schema),
  });
  const held = useWatch({ control, name: 'shop_needs_tax_ids' });

  useEffect(() => {
    reset(values);
  }, [values, reset]);

  return (
    <form noValidate onSubmit={handleSubmit((output) => onSubmit(output))} aria-label={t('finance.gstSetup.shop.formLabel')}>
      <Stack spacing={2} sx={{ maxWidth: 560 }}>
        <Alert severity={open ? 'success' : 'warning'}>{t(open ? 'finance.gstSetup.shop.open' : 'finance.gstSetup.shop.closed')}</Alert>
        <RhfSwitch
          control={control}
          name="shop_needs_tax_ids"
          label={t('finance.gstSetup.shop.switchLabel')}
          hint={t(held ? 'finance.gstSetup.shop.hintOn' : 'finance.gstSetup.shop.hintOff')}
        />
        <SaveRow busy={busy} dirty={formState.isDirty} errorMessage={errorMessage} />
      </Stack>
    </form>
  );
}
