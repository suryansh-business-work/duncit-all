import { useEffect } from 'react';
import { useController, type Control } from 'react-hook-form';
import { useQuery } from '@apollo/client/react';
import { Box, ListItem, MenuItem, Stack } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { DuncitIconButton } from '@duncit/buttons';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import ProductCardRow from '../../../components/ProductCardRow';
import RhfNumberField from '../../../components/form/RhfNumberField';
import { TWO_COLUMNS } from '../../../lib/layout';
import { COMBO_PRODUCT } from '../../../queries/combos';
import type { ComboValues } from './combo.types';

interface ComboItemRowProps {
  control: Control<ComboValues>;
  index: number;
  productId: string;
  onRemove: () => void;
}

/** One product of the set, with its size (when it comes in sizes) and how many. */
export default function ComboItemRow({ control, index, productId, onRemove }: Readonly<ComboItemRowProps>) {
  const { t } = useTranslation();
  const product = useQuery(COMBO_PRODUCT, { variables: { id: productId } }).data?.storeAdminProduct;
  const { onChange: setNeedsVariant } = useController({ control, name: `items.${index}.needs_variant` }).field;
  const { value: variantId } = useController({ control, name: `items.${index}.variant_id` }).field;
  const variants = product?.variants ?? [];
  const hasVariants = variants.length > 0;
  useEffect(() => {
    if (product) setNeedsVariant(hasVariants);
    // The setter is new on every draw; only the product's own answer matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product, hasVariants]);
  const name = product?.title || product?.product_name || t('shell.a11y.loading');
  const price = variants.find((variant) => variant.id === variantId)?.price ?? product?.price ?? 0;
  return (
    <ListItem divider disableGutters sx={{ display: 'block' }}>
      <Stack spacing={1.5} sx={{ py: 1 }}>
        <ProductCardRow title={name} imageUrl={product?.image_url ?? ''} price={price}>
          <DuncitIconButton aria-label={t('shell.a11y.removeNamed', { vars: { name } })} onClick={onRemove}>
            <CloseIcon fontSize="small" />
          </DuncitIconButton>
        </ProductCardRow>
        <Box sx={TWO_COLUMNS}>
          {product && hasVariants && (
            <RhfTextField control={control} name={`items.${index}.variant_id`} label={product.variant_option || t('ecommPortal.combos.variant')} select required>
              {variants.map((variant) => (
                <MenuItem key={variant.id} value={variant.id}>
                  {variant.option_label}
                </MenuItem>
              ))}
            </RhfTextField>
          )}
          <RhfNumberField control={control} name={`items.${index}.qty`} label={t('ecommPortal.combos.qty')} whole required />
        </Box>
      </Stack>
    </ListItem>
  );
}
