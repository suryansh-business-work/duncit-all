import { useMemo } from 'react';
import { Link as RouterLink } from 'react-router';
import { Link, Typography } from '@mui/material';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import ReplayIcon from '@mui/icons-material/Replay';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { DuncitButton } from '@duncit/buttons';
import { podShopDeliveryText, REFUND_POLICY_SLUG, type PodShopTermsView } from '@duncit/utils';
import { useDeliveryAddress } from '../../hooks/useDeliveryAddress';
import { useTranslation } from '../../i18n/useTranslation';
import { formatRupees } from '../pod-details-page/product-specs';
import { useProductShippingQuote } from '../product-checkout-page/useProductShippingQuote';
import ProductFactRow from './ProductFactRow';

interface Props {
  /** The cart line a delivery quote would ship, or null while no pod stocks it. */
  line: { product_id: string; pod_id: string; variant_id?: string } | null;
  returnDays?: number | null;
  /** The brand's delivery terms; left out, the row reads as the quote alone. */
  terms?: PodShopTermsView | null;
  brand?: { id?: string | null; name: string } | null;
  onBrand: (brandId: string) => void;
}

/** Delivery, return and seller, each one line with the detail behind it. */
export default function ProductFacts({ line, returnDays, terms, brand, onBrand }: Readonly<Props>) {
  const { t } = useTranslation();
  const { selected } = useDeliveryAddress();
  const pincode = selected?.pincode ?? '';
  const items = useMemo(() => (line ? [{ ...line, quantity: 1 }] : []), [line]);
  const { quote } = useProductShippingQuote(items, pincode);

  let delivery = t('mweb.productDetailPage.delivery');
  if (quote) {
    delivery =
      quote.total > 0
        ? t('mweb.productDetailPage.deliveryTo', { vars: { price: formatRupees(quote.total), pincode } })
        : t('mweb.productDetailPage.deliveryFreeTo', { vars: { pincode } });
  }
  const deliveryTerms = terms ? podShopDeliveryText(terms, { t, formatPrice: formatRupees }) : '';
  const returns = returnDays
    ? t('mweb.productDetailPage.returnDays', { vars: { days: returnDays } })
    : t('mweb.productDetailPage.noReturn');

  return (
    <>
      <ProductFactRow
        testId="product-fact-delivery"
        icon={<LocalShippingOutlinedIcon />}
        title={delivery}
        subtitle={
          deliveryTerms || t(quote ? 'mweb.productDetailPage.sameAtCheckout' : 'mweb.productDetailPage.deliveryAtCheckout')
        }
      >
        <Link component={RouterLink} to="/address-book" variant="body2" sx={{ fontWeight: 700 }}>
          {t('mweb.productDetailPage.changeAddress')}
        </Link>
      </ProductFactRow>
      <ProductFactRow
        testId="product-fact-return"
        icon={<ReplayIcon />}
        title={returns}
        subtitle={t('mweb.productDetailPage.readPolicy')}
      >
        <Link
          href={`/policies/${REFUND_POLICY_SLUG}`}
          target="_blank"
          rel="noopener"
          variant="body2"
          sx={{ fontWeight: 700 }}
        >
          {t('mweb.productDetailPage.readPolicy')}
        </Link>
      </ProductFactRow>
      {brand && (
        <ProductFactRow
          testId="product-fact-seller"
          icon={<StorefrontOutlinedIcon />}
          title={t('mweb.productDetailPage.soldBy', { vars: { brand: brand.name } })}
          subtitle={t('mweb.productDetailPage.marketplace')}
        >
          {brand.id ? (
            <DuncitButton
              data-testid="product-fact-about-brand"
              size="small"
              onClick={() => onBrand(brand.id as string)}
              sx={{ fontWeight: 700 }}
            >
              {t('mweb.productDetailPage.aboutBrand', { vars: { brand: brand.name } })}
            </DuncitButton>
          ) : (
            <Typography variant="body2">{brand.name}</Typography>
          )}
        </ProductFactRow>
      )}
    </>
  );
}
