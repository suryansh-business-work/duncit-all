import { Box, ButtonBase, Chip, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import StarRoundedIcon from '@mui/icons-material/StarRounded';
import { radii } from '@duncit/auth-tokens';
import { CartControlNoticeChip, CartQuantityControl, useCartControlNotice } from '@duncit/ui';
import type { ShopProduct } from './queries';
import { useCartControlLabels } from '../../components/cart/useCartControlLabels';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  product: ShopProduct;
  priceFormat: (amount: number) => string;
  /** How many of this product the cart's quick-add line holds; 0 when it has none. */
  quantity: number;
  /** The most that line may hold — its pod's stock. */
  max: number;
  /** The quick-add is looking the pod up: taps wait. */
  busy: boolean;
  /** View only until ordering opens: nothing goes into the cart. */
  comingSoon?: boolean;
  onOpen: (id: string) => void;
  /** The quantity one step away; 0 takes the product out of the cart. */
  onQuantity: (product: ShopProduct, next: number) => void;
}

const ONE_LINE_SX = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;

const PHOTO_SX = {
  aspectRatio: '4 / 5',
  borderRadius: `${radii.xs}px`,
  overflow: 'hidden',
  bgcolor: 'action.hover',
} as const;

/** Lies exactly over the photo without being inside the tappable area, so the
 * cart control never sits inside a button. Only the control takes taps. */
const PHOTO_OVERLAY_SX = {
  position: 'absolute',
  top: 0,
  left: 0,
  right: 0,
  aspectRatio: '4 / 5',
  pointerEvents: 'none',
} as const;

/** The photo's bottom-right corner: a white "+" that opens into the stepper. */
const CONTROL_SX = {
  position: 'absolute',
  right: 8,
  bottom: 8,
  pointerEvents: 'auto',
  borderRadius: 999,
  boxShadow: (theme: Theme) => theme.shadows[3],
  bgcolor: 'background.paper',
  '& button[data-testid$="-add"]': { bgcolor: 'background.paper', color: 'text.primary' },
} as const;

const CHIP_SX = { position: 'absolute', top: 8, right: 8, height: 24, fontWeight: 700, fontSize: 11 } as const;

/** One product tile in the Pod Shop grid — a tall photo, then brand, name and
 * price. Tapping opens the product page; the control on the photo quick-adds
 * via the cheapest pod (with a light haptic where supported), then steps or
 * removes that same cart line. */
export default function ShopProductCard({
  product,
  priceFormat,
  quantity,
  max,
  busy,
  comingSoon = false,
  onOpen,
  onQuantity,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const labels = useCartControlLabels()(product.product_name);
  const notice = useCartControlNotice(quantity);
  const imageUrl = product.image_url || product.images?.[0] || '';
  const summary = product.review_summary;
  const hasRating = !!summary && summary.total > 0;
  const outOfStock = product.pod_available_count <= 0;
  // Nothing more goes in while it is view only or sold out; what is in can come out.
  const canAdd = !comingSoon && !outOfStock;
  const change = (next: number) => {
    if (next > quantity) globalThis.navigator?.vibrate?.(8);
    onQuantity(product, next);
  };
  return (
    <Box data-testid={`shop-product-${product.id}`} sx={{ position: 'relative', minWidth: 0 }}>
      <ButtonBase
        onClick={() => onOpen(product.id)}
        aria-label={t('mweb.checkout.viewProduct', { vars: { name: product.product_name } })}
        sx={{ display: 'block', width: '100%', textAlign: 'left', fontFamily: 'inherit' }}
      >
        <Box sx={PHOTO_SX}>
          {imageUrl && (
            <Box
              component="img"
              src={imageUrl}
              alt={product.product_name}
              loading="lazy"
              sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          )}
        </Box>
        <Box sx={{ pt: 1 }}>
          {product.brand_name && (
            <Typography
              sx={{
                ...ONE_LINE_SX,
                fontSize: 11,
                textTransform: 'uppercase',
                letterSpacing: '0.06em',
                color: 'text.secondary',
              }}
            >
              {product.brand_name}
            </Typography>
          )}
          <Typography
            data-testid={`shop-product-name-${product.id}`}
            sx={{ ...ONE_LINE_SX, fontSize: 14, lineHeight: '19px' }}
          >
            {product.product_name}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.75, mt: 0.25 }}>
            <Typography data-testid={`shop-product-price-${product.id}`} sx={{ fontSize: 15, fontWeight: 700 }}>
              {priceFormat(product.unit_cost)}
            </Typography>
            {hasRating && (
              <Box
                data-testid={`shop-product-rating-${product.id}`}
                sx={{ display: 'flex', alignItems: 'center', gap: 0.25 }}
              >
                <StarRoundedIcon sx={{ fontSize: 14, color: 'warning.main' }} />
                <Typography variant="caption" sx={{ fontWeight: 700 }}>
                  {summary.average_rating.toFixed(1)}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  ({summary.total})
                </Typography>
              </Box>
            )}
          </Box>
        </Box>
      </ButtonBase>
      {outOfStock && (
        <Chip
          data-testid={`shop-product-oos-${product.id}`}
          label={t('mweb.shop.outOfStock')}
          size="small"
          sx={{ ...CHIP_SX, bgcolor: 'grey.800', color: 'common.white' }}
        />
      )}
      {comingSoon && !outOfStock && (
        <Chip
          data-testid={`shop-product-soon-${product.id}`}
          label={t('mweb.shop.comingSoon')}
          size="small"
          sx={{ ...CHIP_SX, bgcolor: 'background.paper', color: 'text.primary' }}
        />
      )}
      <Box sx={PHOTO_OVERLAY_SX}>
        <CartControlNoticeChip notice={notice} labels={labels} testId={`shop-product-${product.id}-notice`} />
        {(canAdd || quantity > 0) && (
          <CartQuantityControl
            quantity={quantity}
            max={canAdd ? max : quantity}
            labels={labels}
            onChange={change}
            busy={busy}
            testIdPrefix={`shop-product-${product.id}`}
            sx={CONTROL_SX}
          />
        )}
      </Box>
    </Box>
  );
}
