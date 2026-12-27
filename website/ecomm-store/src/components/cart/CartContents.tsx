import { Link as RouterLink } from 'react-router';
import { Stack } from '@mui/material';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { DuncitButton } from '@duncit/buttons';
import { Loader } from '@duncit/ui';

import { useCart } from '../../app/providers/CartProvider';
import { paths } from '../../lib/paths';
import { useStoreT } from '../../i18n';
import { EmptyState } from '../EmptyState';
import { CartLineRow } from './CartLineRow';

interface CartLinesProps {
  onNavigate?: () => void;
  /** The /cart page's larger rows. */
  roomy?: boolean;
}

/** The cart's lines, or the empty state. Shared by the drawer and the /cart page. */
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
  return (
    <Stack component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {cart.lines.map((line) => (
        <CartLineRow key={`${line.product_id}:${line.variant_id}`} line={line} roomy={roomy} />
      ))}
    </Stack>
  );
}
