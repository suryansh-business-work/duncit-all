import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import ImageNotSupportedIcon from '@mui/icons-material/ImageNotSupported';
import RemoveIcon from '@mui/icons-material/Remove';
import { Box, Paper, Stack, Typography } from '@mui/material';
import { radii } from '@duncit/auth-tokens';
import { DuncitIconButton } from '@duncit/buttons';
import {
  clampPodProductQty,
  podProductImage,
  podProductLineTotal,
  podProductStock,
  type PodPickerProduct,
} from '@duncit/utils';
import { formatMoney } from './format';
import type { Translate } from './i18n/useTranslation';

interface Props {
  product: PodPickerProduct;
  quantity: number;
  onQuantityChange: (next: number) => void;
  onRemove: () => void;
  disabled?: boolean;
  t: Translate;
}

/** One attached product on Step 4: thumbnail, name, quantity stepper and line
 * total. Its product is already chosen, so the stepper is live here — the
 * selection gate only governs the picker. */
export default function AttachedProductRow({
  product,
  quantity,
  onQuantityChange,
  onRemove,
  disabled,
  t,
}: Readonly<Props>) {
  const image = podProductImage(product);
  const stock = podProductStock(product);
  const step = (delta: number) => onQuantityChange(clampPodProductQty(quantity + delta, product));

  return (
    <Paper variant="outlined" sx={{ p: 1.5 }}>
      <Stack direction="row" spacing={1.5} sx={{
        alignItems: "center"
      }}>
        <Box
          sx={{
            width: 56,
            height: 56,
            flexShrink: 0,
            borderRadius: `${radii.xs}px`,
            bgcolor: 'action.hover',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {image ? (
            <Box
              component="img"
              src={image}
              alt=""
              sx={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <ImageNotSupportedIcon fontSize="small" color="disabled" />
          )}
        </Box>

        <Stack
          sx={{
            flexGrow: 1,
            minWidth: 0
          }}>
          <Typography variant="subtitle2" noWrap>
            {product.product_name}
          </Typography>
          <Typography variant="caption" noWrap sx={{
            color: "text.secondary"
          }}>
            {t('podProduct.perUnit', { vars: { cost: formatMoney(product.unit_cost) } })}
          </Typography>
        </Stack>

        <Stack direction="row" spacing={0.5} sx={{
          alignItems: "center"
        }}>
          <DuncitIconButton
            size="small"
            aria-label={t('podProduct.decreaseQty')}
            onClick={() => step(-1)}
            disabled={disabled || quantity <= 1}
          >
            <RemoveIcon fontSize="small" />
          </DuncitIconButton>
          <Typography variant="body2" sx={{ minWidth: 28, textAlign: 'center' }}>
            {quantity}
          </Typography>
          <DuncitIconButton
            size="small"
            aria-label={t('podProduct.increaseQty')}
            onClick={() => step(1)}
            disabled={disabled || (stock > 0 && quantity >= stock)}
          >
            <AddIcon fontSize="small" />
          </DuncitIconButton>
        </Stack>

        <Typography variant="subtitle2" sx={{ minWidth: 88, textAlign: 'right' }}>
          {formatMoney(podProductLineTotal(product, quantity))}
        </Typography>

        <DuncitIconButton
          aria-label={t('podProduct.removeProduct')}
          onClick={onRemove}
          color="error"
          disabled={disabled}
        >
          <DeleteIcon />
        </DuncitIconButton>
      </Stack>
    </Paper>
  );
}
