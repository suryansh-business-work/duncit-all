import type { Control } from 'react-hook-form';
import { RhfTextField } from '@duncit/forms';
import type { ProductSettingsValues } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/app-settings';

/** Where the product was made, as its buyers are shown it. Native twin: ProductSettingsForm. */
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
    </>
  );
}
