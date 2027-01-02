import { useQuery } from '@apollo/client/react';
import { Alert, AlertTitle, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';
import { useTranslation } from '@duncit/shell';
import { POD_SHOP_DISCLOSURE_GAPS, type PodShopGap } from './queries';

const GAP_KEYS: Record<string, string> = {
  SELLER_NAME: 'products.podShopPolicy.gapSellerName',
  SELLER_ADDRESS: 'products.podShopPolicy.gapSellerAddress',
  SELLER_GSTIN: 'products.podShopPolicy.gapSellerGstin',
  CUSTOMER_CARE: 'products.podShopPolicy.gapCustomerCare',
  COUNTRY_OF_ORIGIN: 'products.podShopPolicy.gapCountryOfOrigin',
  GRIEVANCE_OFFICER: 'products.podShopPolicy.gapGrievanceOfficer',
};

interface Props {
  /** The brand whose products are checked; left out, Duncit's own. */
  brandId?: string;
}

/** Warns an admin about what the Pod Shop cannot show a buyer yet. Nothing when all is on record. */
export default function PodShopGapsAlert({ brandId }: Readonly<Props>) {
  const { t } = useTranslation();
  const { data, error } = useQuery<{ podShopDisclosureGaps: PodShopGap[] }>(POD_SHOP_DISCLOSURE_GAPS, {
    variables: { brandId: brandId ?? null },
    fetchPolicy: 'cache-and-network',
  });

  if (error) {
    return <Alert severity="error">{parseApiError(error, t('products.podShopPolicy.gapsFailed'))}</Alert>;
  }
  const gaps = data?.podShopDisclosureGaps ?? [];
  if (gaps.length === 0) return null;

  return (
    <Alert severity="warning">
      <AlertTitle>{t('products.podShopPolicy.gapsTitle')}</AlertTitle>
      <ul>
        {gaps.map((gap) => (
          <li key={gap.code}>
            {GAP_KEYS[gap.code] ? t(GAP_KEYS[gap.code], { vars: { count: gap.count } }) : gap.code}
          </li>
        ))}
      </ul>
      <Typography variant="body2">
        {brandId ? t('products.podShopPolicy.gapsFixBrand') : t('products.podShopPolicy.gapsFixDuncit')}
      </Typography>
    </Alert>
  );
}
