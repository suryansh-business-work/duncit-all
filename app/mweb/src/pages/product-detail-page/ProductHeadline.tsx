import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '../../i18n/useTranslation';
import { formatRupees } from '../pod-details-page/product-specs';

interface Props {
  brandName?: string;
  name: string;
  price: number;
  /** The MRP to strike through, or 0 for none. */
  mrp: number;
}

/** Brand over the name, then the price with its MRP struck through beside it. */
export default function ProductHeadline({ brandName, name, price, mrp }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Box>
      {brandName && (
        <Typography
          data-testid="product-detail-brand-name"
          sx={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'text.secondary' }}
        >
          {brandName}
        </Typography>
      )}
      <Typography
        component="h1"
        data-testid="product-detail-name"
        sx={{ mt: 0.5, fontSize: 22, fontWeight: 700, lineHeight: '28px' }}
      >
        {name}
      </Typography>
      <Stack direction="row" spacing={1.5} sx={{ mt: 0.75, alignItems: 'baseline' }}>
        <Typography data-testid="product-detail-price" sx={{ fontSize: 24, fontWeight: 700, lineHeight: '30px' }}>
          {formatRupees(price)}
        </Typography>
        {mrp > 0 && (
          <Typography
            data-testid="product-detail-mrp"
            sx={{ fontSize: 13, color: 'text.secondary', textDecoration: 'line-through' }}
          >
            {t('mweb.productDetailPage.mrp', { vars: { amount: formatRupees(mrp) } })}
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
