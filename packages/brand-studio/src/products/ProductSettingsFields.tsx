import { Controller, type Control } from 'react-hook-form';
import { FormControlLabel, Switch, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { RETURN_WINDOW_MAX_DAYS, type ProductSettingsValues as SettingsValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';
import ProductOriginFields from './ProductOriginFields';

/** The stock alert, return window and origin of one listing. */
export default function ProductSettingsFields({ control, available }: Readonly<{ control: Control<SettingsValues, any, SettingsValues>; available: number }>) {
  const { t } = useTranslation();
  return (
    <>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('partners.listProductsPage.unitsAvailable', { count: available })}
      </Typography>
      <RhfTextField
        control={control}
        name="low_stock_alert"
        label={t('partners.listProductsPage.lowStockThreshold')}
        type="number"
        slotProps={{ htmlInput: { min: 0, step: 1, inputMode: 'numeric' } }}
        hint={t('partners.listProductsPage.lowStockHint')}
        sx={{ maxWidth: 260 }}
      />
      <Controller
        control={control}
        name="notify_low_stock"
        render={({ field }) => (
          <FormControlLabel
            control={<Switch checked={field.value} onChange={(_, checked) => field.onChange(checked)} />}
            label={t('partners.listProductsPage.notifyMeWhenThisProductHits')}
          />
        )}
      />
      <RhfTextField
        control={control}
        name="return_window_days"
        label={t('partners.productSettings.returnWindowLabel')}
        type="number"
        slotProps={{ htmlInput: { min: 0, max: RETURN_WINDOW_MAX_DAYS, step: 1, inputMode: 'numeric' } }}
        hint={t('partners.productSettings.returnWindowHint')}
        sx={{ maxWidth: 420 }}
        data-testid="product-settings-return-window"
      />
      <ProductOriginFields control={control} />
    </>
  );
}
