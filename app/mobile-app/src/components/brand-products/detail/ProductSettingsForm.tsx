import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';
import { makeProductSettingsSchema, type ProductSettingsValues } from '@duncit/forms/schemas';

import { DeskNotice, type DeskNoticeValue } from '@/components/brand-studio/DeskNotice';
import { DuncitButton } from '@/components/DuncitButton';
import { FormTextField } from '@/components/FormTextField';
import { PinnedScroll } from '@/components/PinnedScroll';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ToggleRow } from '@/components/ToggleRow';
import { UpdateProductSettingsDocument } from '@/graphql/brand-products';
import type { BrandProduct } from '@/hooks/useBrandProducts';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';
import { formResolver } from '@/utils/form-resolver';

const DEFAULT_LOW_STOCK = 5;

/** The low-stock alert and how long a buyer may return the product. Web twin: ProductSettingsPage. */
export function ProductSettingsForm({ product }: Readonly<{ product: BrandProduct }>) {
  const { t } = useTranslation();
  const schema = useMemo(() => makeProductSettingsSchema(t), [t]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<DeskNoticeValue | null>(null);
  const { control, handleSubmit, setValue } = useForm<
    ProductSettingsValues,
    unknown,
    ProductSettingsValues
  >({
    resolver: formResolver<ProductSettingsValues>(schema),
    defaultValues: {
      low_stock_alert: product.low_stock_alert ?? DEFAULT_LOW_STOCK,
      notify_low_stock: product.notify_low_stock ?? false,
      return_window_days: product.return_window_days ?? 0,
      country_of_origin: product.country_of_origin ?? '',
      importer_details: product.importer_details ?? '',
      warranty_terms: product.warranty_terms ?? '',
      return_shipping: product.return_shipping ?? '',
    },
  });
  const notify = useWatch({ control, name: 'notify_low_stock' });
  const save = handleSubmit(async (values) => {
    setBusy(true);
    setNotice(null);
    try {
      await graphqlRequest(
        UpdateProductSettingsDocument,
        { id: product.id, ...values },
        { auth: true },
      );
      setNotice({ tone: 'success', text: t('partners.listProductsPage.settingsSaved') });
    } catch (err) {
      setNotice({ tone: 'error', text: toErrorMessage(err, t('mweb.brandOrders.actionFailed')) });
    } finally {
      setBusy(false);
    }
  });
  return (
    <PinnedScroll
      barTestID="product-settings-bar"
      bar={
        <DuncitButton
          label={
            busy
              ? t('partners.listProductsPage.saving')
              : t('partners.listProductsPage.saveSettings')
          }
          size="lg"
          fullWidth
          loading={busy}
          testID="product-settings-save"
          onPress={() => fireAndForget(save())}
        />
      }
    >
      <YStack gap={spacing.lg} testID="product-settings-form">
        <YStack backgroundColor="$soft" borderRadius={radii.md} padding={spacing.md}>
          <Text fontSize={13} color="$color" testID="product-settings-available">
            {t('partners.listProductsPage.unitsAvailable', {
              count: product.available_count ?? product.inventory_count,
            })}
          </Text>
        </YStack>
        <FormTextField
          control={control}
          name="low_stock_alert"
          label={t('partners.listProductsPage.lowStockThreshold')}
          hint={t('partners.listProductsPage.lowStockHint')}
          keyboardType="number-pad"
          digitsOnly
        />
        <SurfaceCard padding={spacing.md}>
          <ToggleRow
            label={t('partners.listProductsPage.notifyMeWhenThisProductHits')}
            value={notify}
            onChange={(next) => setValue('notify_low_stock', next, { shouldDirty: true })}
            testID="product-settings-notify"
          />
        </SurfaceCard>
        <FormTextField
          control={control}
          name="return_window_days"
          label={t('partners.productSettings.returnWindowLabel')}
          hint={t('partners.productSettings.returnWindowHint')}
          keyboardType="number-pad"
          digitsOnly
        />
        <FormTextField
          control={control}
          name="country_of_origin"
          label={t('partners.productSettings.originLabel')}
          hint={t('partners.productSettings.originHint')}
        />
        <FormTextField
          control={control}
          name="importer_details"
          label={t('partners.productSettings.importerLabel')}
          hint={t('partners.productSettings.importerHint')}
          multiline
        />
        <FormTextField
          control={control}
          name="warranty_terms"
          label={t('partners.productSettings.warrantyLabel')}
          hint={t('partners.productSettings.warrantyHint')}
        />
        <FormTextField
          control={control}
          name="return_shipping"
          label={t('partners.productSettings.returnShippingLabel')}
          hint={t('partners.productSettings.returnShippingHint')}
        />
        <DeskNotice notice={notice} testID="product-settings-notice" />
      </YStack>
    </PinnedScroll>
  );
}
