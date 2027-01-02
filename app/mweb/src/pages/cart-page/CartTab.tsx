import { useMemo } from 'react';
import { Box, Card, Stack, Typography } from '@mui/material';
import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useNavigate } from 'react-router';
import { useCart, cartLineKey, type CartLine } from '../../components/cart/CartContext';
import { useWishlist } from '../../components/cart/WishlistContext';
import EmptyState from '../../components/EmptyState';
import { STICKY_BAR_SX } from '../../components/cart/stickyBarSx';
import { spacing } from '@duncit/auth-tokens';
import { FLOATING_BAR_BOTTOM, floatingSurfaceSx } from '@duncit/ui/floating-bar';
import { usePricing } from '../../hooks/usePricing';
import { useTranslation } from '../../i18n/useTranslation';
import CartPodGroup from './CartPodGroup';
import { canOrderAll } from '@duncit/utils';
import { useShopOrdering } from '../../hooks/useShopOrdering';
import RollingNumber from '../../components/motion/RollingNumber';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

/** The Cart tab — every product added from any Pod Shop, grouped by pod. The
 * WHOLE cart checks out as ONE standalone PRODUCT payment (separate from any
 * pod booking) via the combined product checkout. */
export default function CartTab() {
  const { t } = useTranslation();
  const { lines, setLine, removeLine, clearAll } = useCart();
  const { moveFromCart } = useWishlist();
  const { format: priceFormat } = usePricing();
  const navigate = useNavigate();
  const ordering = useShopOrdering();
  const orderable = canOrderAll(ordering, lines.map((line) => line.product_id));

  const groups = useMemo(() => {
    const byPod = new Map<string, { title: string; lines: CartLine[] }>();
    for (const line of lines) {
      const group = byPod.get(line.pod_id) ?? { title: line.pod_title, lines: [] };
      group.lines.push(line);
      byPod.set(line.pod_id, group);
    }
    return Array.from(byPod.entries());
  }, [lines]);

  const grandTotal = useMemo(
    () => lines.reduce((sum, line) => sum + line.unit_cost * line.quantity, 0),
    [lines],
  );

  if (groups.length === 0) {
    return (
      <EmptyState
        testId="cart-empty"
        icon={<ShoppingCartOutlinedIcon />}
        title={t('mweb.cart.empty')}
        hint={t('mweb.cart.emptyBody')}
        actionLabel={t('mweb.cart.exploreShop')}
        onAction={() => navigate('/shop')}
      />
    );
  }

  return (
    <Stack spacing={2} sx={RISE_CHILDREN_SX}>
      {groups.map(([podId, group]) => (
        <CartPodGroup
          key={podId}
          podId={podId}
          podTitle={group.title}
          lines={group.lines}
          priceFormat={priceFormat}
          onSetQuantity={(line, quantity) => setLine(line, quantity)}
          onRemove={(line) => removeLine(podId, cartLineKey(line))}
          onMoveToWishlist={moveFromCart}
        />
      ))}
      <Card sx={{ p: 2 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {t('mweb.cart.total')}
          </Typography>
          <Typography sx={{ fontSize: '1.125rem', fontWeight: 700 }} data-testid="cart-total">
            <RollingNumber value={priceFormat(grandTotal)} />
          </Typography>
        </Stack>
      </Card>
      <DuncitButton
        variant="text"
        onClick={clearAll}
        sx={{ alignSelf: 'center' }}
        data-testid="cart-clear"
      >
        {t('mweb.cart.clear')}
      </DuncitButton>
      {/* The whole cart pays in ONE product payment — delivery is quoted per
          warehouse on the checkout, but there is a single Pay. The CTA stays
          pinned above the bottom nav while the lines scroll. */}
      <Box
        data-testid="cart-checkout-bar"
        sx={[
          STICKY_BAR_SX,
          floatingSurfaceSx,
          { bottom: `calc(${FLOATING_BAR_BOTTOM} + var(--duncit-app-banner-offset, 0px))`, p: `${spacing.md}px` },
        ]}
      >
        {!orderable && (
          <Typography variant="caption" data-testid="cart-soon-note" sx={{ display: 'block', mb: 1, textAlign: 'center', color: 'text.secondary' }}>
            {t('mweb.shop.comingSoonNote')}
          </Typography>
        )}
        <DuncitButton
          variant="contained"
          size="large"
          fullWidth
          onClick={() => navigate('/product-checkout')}
          disabled={!orderable}
          data-testid="cart-checkout"
        >
          {orderable ? t('mweb.cart.checkout') : t('mweb.shop.comingSoon')}
        </DuncitButton>
      </Box>
    </Stack>
  );
}
