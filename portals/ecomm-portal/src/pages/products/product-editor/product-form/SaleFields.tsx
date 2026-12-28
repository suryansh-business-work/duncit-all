import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import RhfDateTimeField from '../../../../components/form/RhfDateTimeField';
import RhfNumberField from '../../../../components/form/RhfNumberField';
import { THREE_COLUMNS } from './layout';
import type { ProductControl } from './product.types';

/** A lower price for a while. The server stops charging and showing it the moment it ends. */
export default function SaleFields({ control, hasVariants }: Readonly<{ control: ProductControl; hasVariants: boolean }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} data-testid="product-sale">
      <Typography component="h3" variant="subtitle2">
        {t('ecommPortal.productEditor.sale')}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {t('ecommPortal.productEditor.saleHint')}
      </Typography>
      {hasVariants && (
        <Typography variant="body2" data-testid="product-sale-by-variants">
          {t('ecommPortal.productEditor.saleVariantsHint')}
        </Typography>
      )}
      <Box sx={THREE_COLUMNS}>
        {!hasVariants && (
          <RhfNumberField
            control={control}
            name="sale_price"
            label={t('ecommPortal.productEditor.salePrice')}
            hint={t('ecommPortal.productEditor.salePriceHint')}
            testId="product-sale-price"
          />
        )}
        <RhfDateTimeField
          control={control}
          name="sale_starts_at"
          label={t('ecommPortal.productEditor.saleStarts')}
          hint={t('ecommPortal.homePage.blankNow')}
        />
        <RhfDateTimeField
          control={control}
          name="sale_ends_at"
          label={t('ecommPortal.productEditor.saleEnds')}
          hint={t('ecommPortal.productEditor.saleEndsHint')}
        />
      </Box>
    </Stack>
  );
}
