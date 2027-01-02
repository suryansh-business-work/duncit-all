import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Box, Stack, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RemoveIcon from '@mui/icons-material/Remove';
import { dock, spacing } from '@duncit/auth-tokens';
import { DuncitButton, DuncitIconButton } from '@duncit/buttons';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { RADIUS } from '../../theme';
import { notify } from '../../components/notify';
import { useTranslation } from '../../i18n/useTranslation';
import { formatRupees } from '../pod-details-page/product-specs';
import ProductQuantityBar from '../pod-details-page/ProductQuantityBar';

interface Props {
  /** The product, for the cart control's accessible names. */
  name: string;
  price: number;
  /** What the cart already holds of this line. */
  inCart: number;
  /** The most the line may hold: its pod's stock. */
  maxQuantity: number;
  /** View only until ordering opens. */
  comingSoon: boolean;
  /** The line's new quantity in the cart. */
  onUpdate: (quantity: number) => void;
}

const CTA_SX = { flex: 1, height: 52, borderRadius: `${RADIUS.input}px`, fontSize: 16, fontWeight: 700 } as const;

/** The product page's bottom bar: how many, then one button that adds them.
 * What the cart already holds is changed or removed on the line above. */
export default function ProductBuyBar({
  name,
  price,
  inCart,
  maxQuantity,
  comingSoon,
  onUpdate,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [picked, setPicked] = useState(1);
  const left = Math.max(0, maxQuantity - inCart);
  const quantity = Math.min(picked, Math.max(1, left));

  let label = t('mweb.productDetailPage.addToCart', { vars: { price: formatRupees(price * quantity) } });
  if (left === 0) label = inCart > 0 ? t('mweb.productDetailPage.goToCart') : t('mweb.shop.outOfStock');
  if (comingSoon) label = t('mweb.shop.comingSoon');
  const canAdd = !comingSoon && left > 0;
  const press = () => {
    if (!canAdd) {
      navigate('/cart');
      return;
    }
    globalThis.navigator?.vibrate?.(8);
    onUpdate(inCart + quantity);
    setPicked(1);
    notify(t('mweb.cartControl.added'), 'success', 3000, {
      label: t('mweb.productDetailPage.goToCart'),
      onClick: () => navigate('/cart'),
    });
  };

  return (
    <Box
      data-testid="product-buy-bar"
      sx={[
        floatingSurfaceSx,
        {
          position: 'sticky',
          bottom: FLOATING_BAR_BOTTOM,
          zIndex: 5,
          display: 'flex',
          flexWrap: 'wrap',
          gap: 1.5,
          mx: `${dock.inset}px`,
          mb: `calc(${dock.gap}px + env(safe-area-inset-bottom, 0px))`,
          p: `${spacing.md}px`,
        },
      ]}
    >
      {inCart > 0 && (
        <ProductQuantityBar
          name={name}
          quantity={inCart}
          // View only: what is in the cart can come down, never go up.
          maxQuantity={comingSoon ? inCart : maxQuantity}
          onUpdate={onUpdate}
        />
      )}
      <Stack
        direction="row"
        role="group"
        aria-label={t('mweb.productDetailPage.quantity')}
        sx={{
          alignItems: 'center',
          height: 52,
          borderRadius: `${RADIUS.input}px`,
          border: 1,
          borderColor: 'divider',
          px: 0.5,
        }}
      >
        <DuncitIconButton
          data-testid="product-qty-less"
          aria-label={t('mweb.productDetailPage.quantityLess')}
          disabled={!canAdd || quantity <= 1}
          onClick={() => setPicked(quantity - 1)}
        >
          <RemoveIcon />
        </DuncitIconButton>
        <Typography data-testid="product-qty" role="status" sx={{ minWidth: 20, textAlign: 'center', fontWeight: 700 }}>
          {quantity}
        </Typography>
        <DuncitIconButton
          data-testid="product-qty-more"
          aria-label={t('mweb.productDetailPage.quantityMore')}
          disabled={!canAdd || quantity >= left}
          onClick={() => setPicked(quantity + 1)}
        >
          <AddIcon />
        </DuncitIconButton>
      </Stack>
      <DuncitButton
        data-testid="product-add-to-cart"
        variant="contained"
        disabled={comingSoon || (left === 0 && inCart === 0)}
        onClick={press}
        sx={CTA_SX}
      >
        {label}
      </DuncitButton>
    </Box>
  );
}
