import { Stack } from '@mui/material';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import EmptyState from '../../components/EmptyState';
import PageHeader from '../../components/PageHeader';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  onBack: () => void;
  onCart: () => void;
}

/** Nothing left to pay for: the page keeps its title and back control over the
 * way back to the cart. */
export default function ProductCheckoutEmpty({ onBack, onCart }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2} sx={{ maxWidth: 720, mx: 'auto', py: 0.5 }}>
      <PageHeader testId="product-checkout-page-header" title={t('mweb.checkout.productTitle')} onBack={onBack} />
      <EmptyState
        testId="product-checkout-empty"
        icon={<ShoppingBagOutlinedIcon />}
        title={t('mweb.checkout.nothingToCheckout')}
        actionLabel={t('mweb.checkout.backToCart')}
        onAction={onCart}
      />
    </Stack>
  );
}
