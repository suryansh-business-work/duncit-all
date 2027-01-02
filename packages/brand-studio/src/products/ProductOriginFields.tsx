import type { Control } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import type { ProductSettingsValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';

/** Origin, warranty and return shipping, as the product's buyers are shown them. Native twin: ProductSettingsForm. */
export default function ProductOriginFields({ control }: Readonly<{ control: Control<ProductSettingsValues> }>) {
  const { t } = useTranslation();
  return (
    <>
      <RhfTextField
        control={control}
        name="country_of_origin"
        label={t('partners.productSettings.originLabel')}
        hint={t('partners.productSettings.originHint')}
        sx={{ maxWidth: 420 }}
        data-testid="product-settings-origin"
      />
      <RhfTextField
        control={control}
        name="importer_details"
        label={t('partners.productSettings.importerLabel')}
        hint={t('partners.productSettings.importerHint')}
        multiline
        minRows={2}
        sx={{ maxWidth: 420 }}
        data-testid="product-settings-importer"
      />
      <RhfTextField
        control={control}
        name="warranty_terms"
        label={t('partners.productSettings.warrantyLabel')}
        hint={t('partners.productSettings.warrantyHint')}
        sx={{ maxWidth: 420 }}
        data-testid="product-settings-warranty"
      />
      <RhfTextField
        control={control}
        name="return_shipping"
        label={t('partners.productSettings.returnShippingLabel')}
        hint={t('partners.productSettings.returnShippingHint')}
        sx={{ maxWidth: 420 }}
        data-testid="product-settings-return-shipping"
      />
    </>
  );
}
