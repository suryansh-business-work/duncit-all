import { Stack } from '@mui/material';
import { FormField } from '@duncit/forms';
import FieldGrid from '../../fields/FieldGrid';
import TagsField from '../../fields/TagsField';
import { useTranslation } from '@duncit/shell';

export default function EcommCatalogSection() {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5}>
      <TagsField
        name="product_categories"
        label={t('crm.common.productCategories')}
        helperText={t('crm.forms.whatTheSellerSellsEG')}
      />
      <FieldGrid>
        <FormField name="catalog_size" label={t('crm.forms.catalogueSize')} size="small" hint={t('crm.forms.catalogueSizeHint')} />
        <FormField name="price_range" label={t('crm.forms.priceRange')} size="small" hint={t('crm.forms.priceRangeHint')} />
      </FieldGrid>
      <FieldGrid>
        <FormField name="fulfilment_mode" label={t('crm.forms.fulfilmentMode')} size="small" hint={t('crm.forms.fulfilmentModeHint')} />
        <FormField name="monthly_orders" label={t('crm.forms.monthlyOrders')} size="small" hint={t('crm.forms.monthlyOrdersHint')} />
      </FieldGrid>
    </Stack>
  );
}
