import { Box, Card, Stack, Typography } from '@mui/material';
import AddShoppingCartIcon from '@mui/icons-material/AddShoppingCart';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import FavoriteBorderIcon from '@mui/icons-material/FavoriteBorder';
import { radii } from '@duncit/auth-tokens';
import { DuncitButton } from '@duncit/buttons';
import { wishlistKey } from '@duncit/utils';
import { useNavigate } from 'react-router';
import type { CartLineMeta } from '../../components/cart/CartContext';
import { useWishlist } from '../../components/cart/WishlistContext';
import EmptyState from '../../components/EmptyState';
import SwipeToDelete from '../../components/motion/SwipeToDelete';
import { usePricing } from '../../hooks/usePricing';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

interface RowProps {
  item: CartLineMeta;
  priceFormat: (amount: number) => string;
  onMoveToCart: (item: CartLineMeta) => void;
  onRemove: (item: CartLineMeta) => void;
}

/** One saved product: thumb, name, pod and price, over Move to cart and Remove. */
function WishlistRow({ item, priceFormat, onMoveToCart, onRemove }: Readonly<RowProps>) {
  const { t } = useTranslation();
  const key = wishlistKey(item);
  return (
    <Stack spacing={1.5} sx={{ py: 1.5 }} data-testid={`wishlist-item-${key}`}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Box sx={{ width: 64, height: 64, borderRadius: `${radii.xs}px`, overflow: 'hidden', flex: '0 0 auto', bgcolor: 'action.hover' }}>
          {item.image_url && (
            <Box component="img" src={item.image_url} alt={item.product_name} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          )}
        </Box>
        <Stack spacing={0.5} sx={{ minWidth: 0, flex: 1 }}>
          <Typography sx={{ fontSize: '0.875rem', fontWeight: 600, lineHeight: 1.3 }}>
            {item.product_name}
            {item.variant_label ? ` — ${item.variant_label}` : ''}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap>
            {item.pod_title}
          </Typography>
        </Stack>
        <Typography sx={{ fontWeight: 700 }} data-testid={`wishlist-price-${key}`}>
          {priceFormat(item.unit_cost)}
        </Typography>
      </Stack>
      <Stack direction="row" spacing={1.5}>
        <DuncitButton
          color="inherit"
          startIcon={<AddShoppingCartIcon />}
          aria-label={t('mweb.cart.moveToCartItem', { vars: { name: item.product_name } })}
          onClick={() => onMoveToCart(item)}
          sx={{ flex: 1, bgcolor: 'action.hover' }}
          data-testid={`wishlist-move-cart-${key}`}
        >
          {t('mweb.cart.moveToCart')}
        </DuncitButton>
        <DuncitButton
          variant="outlined"
          color="inherit"
          startIcon={<DeleteOutlineIcon />}
          aria-label={t('mweb.cart.removeFromWishlist', { vars: { name: item.product_name } })}
          onClick={() => onRemove(item)}
          sx={{ flex: 1, borderColor: 'divider' }}
          data-testid={`wishlist-remove-${key}`}
        >
          {t('mweb.common.remove')}
        </DuncitButton>
      </Stack>
    </Stack>
  );
}

/** The Wishlist tab — products moved out of the cart to buy later. Native
 * twin: components/cart/WishlistTab. */
export default function WishlistTab() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { items, moveToCart, remove } = useWishlist();
  const { format: priceFormat } = usePricing();

  if (items.length === 0) {
    return (
      <EmptyState
        testId="wishlist-empty"
        icon={<FavoriteBorderIcon />}
        title={t('mweb.cart.wishlistEmpty')}
        actionLabel={t('mweb.cart.exploreShop')}
        onAction={() => navigate('/shop')}
      />
    );
  }

  return (
    <Card sx={{ px: 2, py: 0.5, ...RISE_CHILDREN_SX }} data-testid="wishlist-list">
      {items.map((item) => (
        <SwipeToDelete
          key={wishlistKey(item)}
          testId={`wishlist-swipe-${wishlistKey(item)}`}
          onDelete={() => remove(item)}
          sx={{ '&:not(:first-of-type)': { borderTop: 1, borderColor: 'divider' } }}
        >
          <WishlistRow item={item} priceFormat={priceFormat} onMoveToCart={moveToCart} onRemove={remove} />
        </SwipeToDelete>
      ))}
    </Card>
  );
}
