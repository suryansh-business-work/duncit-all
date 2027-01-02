import { Box, Card, Stack, Typography } from '@mui/material';
import { podShopDeliveryText, podShopDisclosureRows, type PodShopTermsView } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { formatRupees } from '../pod-details-page/product-specs';

interface Props {
  terms?: PodShopTermsView | null;
  /** Where no delivery row is drawn above (the pod's product dialog). */
  withDelivery?: boolean;
}

/** Who sells it, where it is from and who answers a complaint. Only what is on record. */
export default function ProductSellerInfo({ terms, withDelivery = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const rows = podShopDisclosureRows(terms, { t });
  const delivery = withDelivery && terms ? podShopDeliveryText(terms, { t, formatPrice: formatRupees }) : '';
  if (rows.length === 0 && !delivery) return null;

  return (
    <Card data-testid="product-seller-info" sx={{ p: 2 }}>
      {delivery && (
        <Typography variant="body2" data-testid="product-seller-delivery" sx={{ mb: rows.length > 0 ? 1.5 : 0 }}>
          {delivery}
        </Typography>
      )}
      {rows.length > 0 && (
        <Box>
          <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
            {t('mweb.podShopTerms.sellerTitle')}
          </Typography>
          {rows.map((row) => (
            <Stack
              key={row.key}
              data-testid={`product-seller-${row.key}`}
              direction="row"
              spacing={2}
              sx={{ justifyContent: 'space-between', py: 1.25, borderTop: 1, borderColor: 'divider' }}
            >
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {row.label}
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: 600, textAlign: 'right', wordBreak: 'break-word' }}>
                {row.value}
              </Typography>
            </Stack>
          ))}
        </Box>
      )}
    </Card>
  );
}
