import { useNavigate } from 'react-router';
import { Badge, Box, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { DuncitIconButton } from '@duncit/buttons';
import { useCart } from '../../components/cart/CartContext';
import HeaderDeliveryAddress from '../../components/app-header/HeaderDeliveryAddress';
import PodOrderingInfo from '../../components/pod-ordering/PodOrderingInfo';
import { useTranslation } from '../../i18n/useTranslation';

/** The Pod Shop's own top bar: back, the title over the delivery place, the
 * buyer's orders and the cart with its count. Native twin: components/shop/ShopHeader. */
export default function ShopHeader() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lines } = useCart();
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <Box
      data-testid="shop-page-header"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        boxSizing: 'border-box',
        height: 78,
        pt: 2.75,
        px: 1.25,
        pb: 0.75,
      }}
    >
      <DuncitIconButton
        data-testid="shop-page-header-back"
        aria-label={t('mweb.common.goBack')}
        onClick={() => navigate(-1)}
        sx={{ width: 44, height: 44, color: 'text.primary' }}
      >
        <ArrowBackIcon />
      </DuncitIconButton>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
          <Typography
            data-testid="shop-page-header-title"
            component="h1"
            noWrap
            sx={{ fontSize: 20, fontWeight: 700, lineHeight: 1.3 }}
          >
            {t('mweb.shop.title')}
          </Typography>
          <PodOrderingInfo list="shop" />
        </Box>
        <HeaderDeliveryAddress signedIn={!!localStorage.getItem('token')} />
      </Box>
      <DuncitIconButton
        data-testid="shop-header-orders"
        aria-label={t('mweb.podShopOrders.myOrders')}
        title={t('mweb.podShopOrders.myOrders')}
        onClick={() => navigate('/orders')}
        sx={{ width: 44, height: 44, color: 'text.primary' }}
      >
        <ReceiptLongOutlinedIcon sx={{ fontSize: 24 }} />
      </DuncitIconButton>
      <DuncitIconButton
        data-testid="shop-header-cart"
        aria-label={t('mweb.shop.openCart', { vars: { count } })}
        onClick={() => navigate('/cart')}
        sx={{ width: 44, height: 44, color: 'text.primary' }}
      >
        <Badge badgeContent={count} color="primary">
          <ShoppingBagOutlinedIcon sx={{ fontSize: 24 }} />
        </Badge>
      </DuncitIconButton>
    </Box>
  );
}
