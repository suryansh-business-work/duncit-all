import { useQuery } from '@apollo/client/react';
import {
  Alert,
  Box,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Divider,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { MY_PRODUCT_ANALYTICS } from './queries';
import { useTranslation } from '@duncit/app-settings';

const money = (symbol: string, value: number) => `${symbol}${Number(value || 0).toLocaleString('en-IN')}`;

function Metric({ label, value }: Readonly<{ label: string; value: string | number }>) {
  return (
    <Box sx={{ p: 1.5, borderRadius: 2, border: 1, borderColor: 'divider', flex: '1 1 130px', minWidth: 120 }}>
      <Typography variant="h6" sx={{
        fontWeight: 950
      }}>
        {value}
      </Typography>
      <Typography variant="caption" sx={{
        color: "text.secondary"
      }}>
        {label}
      </Typography>
    </Box>
  );
}

/** Brand-admin product analytics: orders/units/earnings + purchase locations +
 * per-variant purchases (from order data), and forward-tracked views/clicks. */
export default function ProductAnalyticsPanel({ productId, inSheet }: Readonly<{ productId: string; inSheet?: boolean }>) {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<any>(MY_PRODUCT_ANALYTICS, {
    variables: { product_doc_id: productId },
    fetchPolicy: 'cache-and-network',
  });
  const analytics = data?.myProductAnalytics;

  if (loading && !analytics) {
    return (
      <Stack
        sx={{
          alignItems: "center",
          py: 3
        }}>
        <CircularProgress size={22} aria-label={t('shell.a11y.loading')} />
      </Stack>
    );
  }
  if (error) return <Alert severity="error">{error.message}</Alert>;
  if (!analytics) return null;
  const symbol = analytics.currency_symbol;

  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent>
        <Stack spacing={2}>
          {!inSheet && (
            <Typography variant="h6" component="h2" sx={{
              fontWeight: 950
            }}>
              {t('partners.listProductsPage.analytics')}
            </Typography>
          )}
          <Stack direction="row" spacing={1.5} useFlexGap sx={{
            flexWrap: "wrap"
          }}>
            <Metric label={t('partners.listProductsPage.productViews')} value={analytics.total_views} />
            <Metric label={t('partners.listProductsPage.totalClicks')} value={analytics.total_clicks} />
            <Metric label={t('shell.nav.orders')} value={analytics.orders} />
            <Metric label={t('partners.listProductsPage.unitsSold')} value={analytics.units_sold} />
            <Metric label={t('partners.listProductsPage.grossRevenue')} value={money(symbol, analytics.gross_revenue)} />
            <Metric label={t('partners.listProductsPage.totalEarning')} value={money(symbol, analytics.total_earning)} />
            <Metric label={t('partners.listProductsPage.podsListedIn')} value={analytics.linked_pods} />
          </Stack>
          {analytics.variants.length > 0 && (
            <>
              <Divider />
              <Typography variant="subtitle2" component="h3" sx={{
                fontWeight: 800
              }}>
                {t('partners.listProductsPage.byVariant')}
              </Typography>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>{t('partners.listProductsPage.variant')}</TableCell>
                      <TableCell align="right">{t('partners.listProductsPage.sold')}</TableCell>
                      <TableCell align="right">{t('shell.nav.orders')}</TableCell>
                      <TableCell align="right">{t('partners.listProductsPage.clicks')}</TableCell>
                      <TableCell align="right">{t('partners.listProductsPage.views')}</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {analytics.variants.map((variant: any) => (
                      <TableRow key={variant.variant_id || variant.variant_label}>
                        <TableCell>{variant.variant_label}</TableCell>
                        <TableCell align="right">{variant.units_sold}</TableCell>
                        <TableCell align="right">{variant.orders}</TableCell>
                        <TableCell align="right">{variant.clicks}</TableCell>
                        <TableCell align="right">{variant.views}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </>
          )}
          {analytics.locations.length > 0 && (
            <>
              <Divider />
              <Typography variant="subtitle2" component="h3" sx={{
                fontWeight: 800
              }}>
                {t('partners.listProductsPage.purchaseLocations')}
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap sx={{
                flexWrap: "wrap"
              }}>
                {analytics.locations.map((entry: any) => (
                  <Chip key={entry.location} label={t('partners.listProductsPage.locationSold', { vars: { location: entry.location, count: entry.units_sold } })} size="small" />
                ))}
              </Stack>
            </>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}
