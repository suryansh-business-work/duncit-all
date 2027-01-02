import type { ReactNode } from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import LocalShippingOutlinedIcon from '@mui/icons-material/LocalShippingOutlined';
import PaymentsOutlinedIcon from '@mui/icons-material/PaymentsOutlined';
import { brandReturnPickupStateKey, brandReturnRefundStateKey, brandReturnStatus, formatMoney } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import Fact from '../brand-studio-shared/Fact';
import FoldSection from './FoldSection';
import type { BrandReturn } from './queries';

function DetailSection({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  return (
    <Stack spacing={0.75}>
      <Typography component="h3" variant="subtitle2" sx={{ fontWeight: 700 }}>{title}</Typography>
      {children}
    </Stack>
  );
}

/** A fact only when it has something to say. */
const Line = ({ label, value }: Readonly<{ label: string; value: string | number }>) => (value === '' ? null : <Fact label={label} value={value} />);

/** Items and reason of one return, then its pickup, refund and history folded. Native twin: ReturnDetailSections. */
export default function ReturnDetailSections({ row }: Readonly<{ row: BrandReturn }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { pickup, refund } = row;
  const statusLine = (state: string) => `${t('shell.common.status')}: ${state}`;
  const eventLine = (event: BrandReturn['events'][number]) => `${t(brandReturnStatus(event.status).key)} · ${formatDateTime(event.at)}`;
  const latest = row.events.at(-1);
  return (
    <Stack spacing={2}>
      <DetailSection title={t('partners.returns.itemsHeading')}>
        {row.items.map((item) => (
          <Box key={`${item.product_id}-${item.variant_id}`}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{item.variant_label ? `${item.name} · ${item.variant_label}` : item.name}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {t('partners.returns.itemQtyPrice', { vars: { qty: item.qty, price: formatMoney(item.unit_cost, { decimals: 2 }) } })}
            </Typography>
          </Box>
        ))}
      </DetailSection>
      <DetailSection title={t('partners.returns.reasonHeading')}>
        <Typography variant="body2">{row.reason}</Typography>
        <Line label={t('partners.returns.buyerComments')} value={row.comments} />
        <Line label={t('partners.returns.decisionNote')} value={row.decision_note} />
      </DetailSection>
      <Box>
        <FoldSection
          testId="brand-return-pickup-section"
          icon={<LocalShippingOutlinedIcon fontSize="small" />}
          title={t('partners.returns.pickupHeading')}
          summary={statusLine(t(brandReturnPickupStateKey(pickup.status)))}
          defaultOpen={Boolean(pickup.last_error)}
        >
          <Line label={t('partners.returns.awb')} value={pickup.awb} />
          <Line label={t('partners.returns.courier')} value={pickup.courier_name} />
          <Line label={t('partners.returns.tracking')} value={pickup.tracking_status} />
          {pickup.last_error && (
            <Alert severity="error" data-testid="brand-return-pickup-error">{t('partners.returns.pickupError', { vars: { error: pickup.last_error } })}</Alert>
          )}
        </FoldSection>
        <FoldSection
          testId="brand-return-refund-section"
          icon={<PaymentsOutlinedIcon fontSize="small" />}
          title={t('partners.returns.refundHeading')}
          summary={statusLine(t(brandReturnRefundStateKey(refund.status)))}
          defaultOpen={refund.status === 'FAILED'}
        >
          {refund.status !== 'NONE' && <Line label={t('partners.returns.refundAmount')} value={formatMoney(refund.amount, { decimals: 2 })} />}
          {refund.coins > 0 && <Line label={t('partners.returns.refundCoins')} value={refund.coins} />}
          {refund.status === 'FAILED' && refund.error && <Alert severity="error" data-testid="brand-return-refund-error">{refund.error}</Alert>}
        </FoldSection>
        <FoldSection
          testId="brand-return-history-section"
          icon={<HistoryRoundedIcon fontSize="small" />}
          title={t('partners.returns.historyHeading')}
          summary={latest ? eventLine(latest) : ''}
        >
          {row.events.map((event) => (
            <Box key={`${event.status}-${event.at}`}>
              <Typography variant="body2">{eventLine(event)}</Typography>
              {(event.note || event.by) && (
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>{[event.note, event.by].filter(Boolean).join(' — ')}</Typography>
              )}
            </Box>
          ))}
        </FoldSection>
      </Box>
    </Stack>
  );
}
