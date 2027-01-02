import { Box } from '@mui/material';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { DuncitButton } from '@duncit/buttons';

import { useCart } from '../../app/providers/CartProvider';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';

const PILL_SX = {
  minWidth: 44,
  height: 44,
  px: 2,
  gap: 1,
  flexShrink: 0,
  borderRadius: `${T.radius.pill}px`,
  bgcolor: T.soft,
  color: T.ctaInk,
  fontSize: '1rem',
  fontWeight: 700,
  '&:hover': { bgcolor: T.soft },
  '& .MuiSvgIcon-root': { fontSize: '1.25rem' },
} as const;

/** The cart and how much is in it: one red-on-pink pill that opens the cart drawer. */
export function CartPill({ testId }: Readonly<{ testId?: string }>) {
  const { t } = useStoreT();
  const { cart, setDrawerOpen } = useCart();
  const count = cart?.item_count ?? 0;
  return (
    <DuncitButton aria-label={t('ecommStore.header.cart', { count })} aria-haspopup="dialog" onClick={() => setDrawerOpen(true)} sx={PILL_SX} data-testid={testId}>
      <ShoppingBagOutlinedIcon aria-hidden />
      {count > 0 ? (
        <Box component="span" aria-hidden>
          {count > 99 ? '99+' : count}
        </Box>
      ) : null}
    </DuncitButton>
  );
}
