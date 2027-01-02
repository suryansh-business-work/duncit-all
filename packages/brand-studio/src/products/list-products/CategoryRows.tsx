import { Box } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import type { Control } from 'react-hook-form';
import { RhfAdminCategoryRows } from '@duncit/category';
import type { ProductListingValues } from './list-products.types';
import { useTranslation } from '@duncit/app-settings';

const PHONE_ROWS_SX = {
  '& [data-testid^="category-rows-row-"]': { bgcolor: 'background.paper', borderRadius: 3, p: 2 },
  '& [data-testid="category-rows-add"]': { width: '100%', border: 0, bgcolor: 'action.selected', py: 1.5, borderRadius: 999 },
};

// Step 1 of the wizard: pick one or more Super → Category → Sub rows the product
// is sold in. The rows are the shared @duncit/category field; a product surfaces
// only in pods whose category matches one of these rows (full Super→Category→Sub).
// A product has no primary category, and a repeated row was never flagged here,
// so the field's optional primary mark and duplicate flag are both left off.
export default function CategoryRows({ control, phone }: Readonly<{ control: Control<ProductListingValues>; phone?: boolean }>) {
  const { t } = useTranslation();
  const rows = (
    <RhfAdminCategoryRows
      control={control}
      name="categories"
      required
      size="medium"
      legend={t('partners.listProductsPage.categoriesLegend')}
      hint={t('partners.listProductsPage.categoriesHint')}
      labels={{ add: t('partners.listProductsPage.addCategory'), remove: () => t('partners.listProductsPage.removeCategory') }}
      icons={{ add: <AddIcon />, remove: <DeleteOutlineIcon /> }}
      components={{ Button: DuncitButton, IconButton: DuncitIconButton }}
    />
  );
  // The app layout: each row a card, Add category across the full width.
  return phone ? <Box sx={PHONE_ROWS_SX}>{rows}</Box> : rows;
}
