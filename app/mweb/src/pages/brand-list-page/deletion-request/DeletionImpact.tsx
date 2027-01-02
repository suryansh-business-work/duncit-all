import { Box, Stack, Typography } from '@mui/material';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import ReceiptLongRoundedIcon from '@mui/icons-material/ReceiptLongRounded';
import { formatMoney } from '@duncit/utils';
import { useTranslation } from '../../../i18n/useTranslation';
import { useDateFormat } from '../../../utils/dateFormat';
import ToneChip from '../../brand-studio-shared/ToneChip';
import FoldSection from '../../brand-returns-page/FoldSection';
import type { DeletionPreview } from '../queries';

/**
 * What deleting the brand would touch: the running orders and open returns,
 * how the request works, and the products that go with it. Native twin:
 * brand-list/DeletionImpact.
 */
export default function DeletionImpact({ preview }: Readonly<{ preview: DeletionPreview }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  const { open_orders: openOrders, open_returns: openReturns, orders, products } = preview.impact;
  const running = openOrders > 0 || openReturns > 0;
  return (
    <Stack spacing={1.5}>
      <Box
        role="status"
        data-testid="deletion-impact"
        sx={{ p: 1.5, borderRadius: 1, bgcolor: running ? 'error.light' : 'action.hover', color: running ? 'error.contrastText' : 'text.primary' }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          {t(running ? 'partners.deletionRequest.warningTitle' : 'partners.deletionRequest.noRunningTitle')}
        </Typography>
        <Typography variant="body2">
          {running
            ? t('partners.deletionRequest.warningCounts', { vars: { orders: openOrders, returns: openReturns } })
            : t('partners.deletionRequest.noRunningBody')}
        </Typography>
      </Box>
      <Typography variant="body2">{t('partners.deletionRequest.howItWorks')}</Typography>
      <Typography variant="body2">{t('partners.deletionRequest.brandWaitsForProducts')}</Typography>
      {orders.length > 0 && (
        <FoldSection
          title={t('partners.deletionRequest.ordersHeadingCount', { vars: { count: openOrders } })}
          summary={t('partners.deletionRequest.ordersTapHint')}
          icon={<ReceiptLongRoundedIcon fontSize="small" />}
          testId="deletion-orders-fold"
        >
          <Stack spacing={1} data-testid="deletion-orders">
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>{t('partners.deletionRequest.ordersRefundHint')}</Typography>
            {orders.map((order) => (
              <Stack key={order.id} direction="row" sx={{ gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{order.order_no}</Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('partners.deletionRequest.orderLine', {
                      vars: {
                        date: formatDate(order.created_at),
                        units: order.units,
                        buyer: order.buyer_name,
                        amount: formatMoney(order.total, { decimals: 2, symbol: order.currency_symbol || undefined }),
                      },
                    })}
                  </Typography>
                </Box>
                <ToneChip label={order.fulfilment_status} tone="neutral" testId={`deletion-order-${order.id}`} />
              </Stack>
            ))}
            {openOrders > orders.length && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {t('partners.deletionRequest.ordersMore', { vars: { shown: orders.length, total: openOrders } })}
              </Typography>
            )}
          </Stack>
        </FoldSection>
      )}
      {products.length > 0 && (
        <FoldSection
          title={t('partners.deletionRequest.productsHeading', { vars: { count: products.length } })}
          summary={t('partners.deletionRequest.productsTapHint')}
          icon={<Inventory2RoundedIcon fontSize="small" />}
          testId="deletion-products-fold"
        >
          <Stack spacing={1} data-testid="deletion-products">
            {products.map((product) => (
              <Stack key={product.id} direction="row" sx={{ gap: 1, alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="body2">{product.product_name}</Typography>
                {!product.is_active && (
                  <ToneChip label={t('partners.ecommBrandPage.paused')} tone="pending" testId={`deletion-product-paused-${product.id}`} />
                )}
              </Stack>
            ))}
          </Stack>
        </FoldSection>
      )}
    </Stack>
  );
}
