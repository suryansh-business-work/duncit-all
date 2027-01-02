import { useNavigate } from 'react-router';
import { Badge, Box } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import IosShareIcon from '@mui/icons-material/IosShare';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { DuncitRoundButton } from '@duncit/buttons';
import { useCart } from '../../components/cart/CartContext';
import { useTranslation } from '../../i18n/useTranslation';
import { shareProduct } from '../../utils/share';

const FAB_SX = {
  width: 42,
  height: 42,
  minWidth: 42,
  minHeight: 42,
  bgcolor: 'background.paper',
  color: 'text.primary',
  '&:hover': { bgcolor: 'background.paper' },
} as const;

/** The round buttons floating on the product photo: back, share and the cart. */
export default function ProductTopBar({ productId, name }: Readonly<{ productId: string; name: string }>) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { lines } = useCart();
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  return (
    <Box
      sx={{
        position: 'absolute',
        top: 'calc(22px + env(safe-area-inset-top, 0px))',
        left: 14,
        right: 14,
        display: 'flex',
        gap: 1,
        zIndex: 2,
      }}
    >
      <DuncitRoundButton
        data-testid="product-detail-close"
        aria-label={t('mweb.common.goBack')}
        onClick={() => navigate(-1)}
        sx={{ ...FAB_SX, mr: 'auto' }}
      >
        <ArrowBackIcon />
      </DuncitRoundButton>
      <DuncitRoundButton
        data-testid="product-detail-share"
        aria-label={t('mweb.productDetailPage.share')}
        onClick={() => shareProduct(productId, name)}
        sx={FAB_SX}
      >
        <IosShareIcon />
      </DuncitRoundButton>
      <DuncitRoundButton
        data-testid="product-detail-cart"
        aria-label={t('mweb.shop.openCart', { vars: { count } })}
        onClick={() => navigate('/cart')}
        sx={FAB_SX}
      >
        <Badge badgeContent={count} color="primary">
          <ShoppingBagOutlinedIcon />
        </Badge>
      </DuncitRoundButton>
    </Box>
  );
}
