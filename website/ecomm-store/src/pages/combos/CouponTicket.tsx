import { Link as RouterLink } from 'react-router';
import { Box, Link, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { DuncitButton } from '@duncit/buttons';
import { notifyError, notifySuccess } from '@duncit/dialogs';

import { useCart } from '../../app/providers/CartProvider';
import { CopyCode } from '../../components/CopyCode';
import type { StorePublicCoupon } from '../../graphql/combos';
import { useMoney } from '../../lib/money';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

/** A code anybody may use: what it takes off, its conditions, and a button that puts it on the cart (or copies it while the cart is empty). */
export function CouponTicket({ coupon }: Readonly<{ coupon: StorePublicCoupon }>) {
  const { t } = useStoreT();
  const money = useMoney();
  const { formatDate } = useDateFormat();
  const { cart, applyCoupon } = useCart();
  const apply = async () => {
    const refusal = await applyCoupon(coupon.code);
    if (refusal) notifyError(refusal);
    else notifySuccess(t('ecommStore.cart.couponApplied'));
  };
  const terms = [
    coupon.new_customers_only ? t('ecommStore.combos.firstOrder') : '',
    coupon.min_order_amount > 0 ? t('ecommStore.combos.minOrder', { vars: { amount: money(coupon.min_order_amount) } }) : '',
    coupon.valid_until ? t('ecommStore.combos.until', { vars: { date: formatDate(coupon.valid_until) } }) : '',
  ].filter(Boolean);
  const hasItems = Boolean(cart?.item_count);
  return (
    <Stack component="li" sx={{ bgcolor: T.surface, border: 1, borderStyle: 'dashed', borderColor: T.inputBorder, borderRadius: `${T.radius.card}px`, p: { xs: '20px', md: '24px' }, gap: '8px' }}>
      <Typography component="h3" sx={{ fontWeight: 600, fontSize: '1.5rem', lineHeight: 1.2 }}>
        {t('ecommStore.combos.percentOff', { vars: { pct: coupon.discount_pct } })}
      </Typography>
      {coupon.description ? <Typography>{coupon.description}</Typography> : null}
      {coupon.for_all_products ? null : (
        <Typography>
          {t('ecommStore.combos.onlyOn')}{' '}
          {coupon.products.map((product, index) => (
            <span key={product.id}>
              {index > 0 ? ', ' : ''}
              <Link component={RouterLink} to={paths.product(product.slug)}>
                {product.title}
              </Link>
            </span>
          ))}
        </Typography>
      )}
      {terms.map((term) => (
        <Typography key={term} sx={{ color: T.muted, fontSize: '0.9375rem' }}>
          {term}
        </Typography>
      ))}
      <Box sx={{ mt: 'auto', pt: '8px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <CopyCode code={coupon.code} />
        {hasItems ? (
          <DuncitButton variant="contained" onClick={apply} aria-label={t('ecommStore.combos.useNamed', { vars: { code: coupon.code } })}>
            {t('ecommStore.combos.use')}
          </DuncitButton>
        ) : null}
      </Box>
    </Stack>
  );
}
