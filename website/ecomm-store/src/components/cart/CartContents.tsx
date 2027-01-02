import { Link as RouterLink } from 'react-router';
import { Box, Stack } from '@mui/material';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { DuncitButton } from '@duncit/buttons';
import { Loader } from '@duncit/ui';

import { useCart } from '../../app/providers/CartProvider';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { EmptyState } from '../EmptyState';
import { CartLineRow } from './CartLineRow';
import { CartSetBox } from './CartSetBox';
import { splitCart } from './cartSets';

interface CartLinesProps {
  onNavigate?: () => void;
  /** The /cart page's larger rows. */
  roomy?: boolean;
}

/** The cart's sets, then its other lines, or the empty state. Shared by the drawer and the /cart page. */
export function CartLines({ onNavigate, roomy = false }: Readonly<CartLinesProps>) {
  const { t } = useStoreT();
  const { cart, loading } = useCart();
  if (!cart && loading) return <Loader label={t('ecommStore.cart.loading')} />;
  if (!cart || cart.lines.length === 0) {
    return (
      <EmptyState
        icon={<ShoppingBagOutlinedIcon />}
        title={t('ecommStore.cart.emptyTitle')}
        body={t('ecommStore.cart.emptyBody')}
        action={
          <DuncitButton component={RouterLink} to={paths.shop} variant="contained" onClick={onNavigate}>
            {t('ecommStore.cart.startShopping')}
          </DuncitButton>
        }
      />
    );
  }
  const { sets, loose } = splitCart(cart.lines, cart.sets);
  return (
    <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, ...(roomy ? { '& > li:first-of-type': { borderTop: 0 } } : {}) }}>
      {sets.map(({ set, rows }) => (
        <Box component="li" key={set.combo_id} sx={{ py: '14px' }}>
          <CartSetBox set={set} saving={cart.combos.find((c) => c.combo_id === set.combo_id)?.saving ?? 0}>
            <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0, px: roomy ? { xs: '14px', md: '20px' } : '14px', '& > li:first-of-type': { borderTop: 0 } }}>
              {rows.map((row) => (
                <CartLineRow key={`${row.line.product_id}:${row.line.variant_id}`} line={row.line} own={row.own} elsewhere={row.elsewhere} roomy={roomy} />
              ))}
            </Stack>
          </CartSetBox>
        </Box>
      ))}
      {loose.map((line) => (
        <CartLineRow key={`${line.product_id}:${line.variant_id}`} line={line} roomy={roomy} />
      ))}
    </Stack>
  );
}
