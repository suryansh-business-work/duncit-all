import type { ReactNode } from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { brandReturnPickupStateKey, brandReturnRefundStateKey, brandReturnStatus, formatMoney } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import Fact from '../brand-studio-shared/Fact';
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

/** Items, reason, pickup, refund and history of one return. Native twin: ReturnDetailSections. */
export default function ReturnDetailSections({ row }: Readonly<{ row: BrandReturn }>) {
  const { t } = useTranslation();
  const { formatDateTime } = useDateFormat();
  const { pickup, refund } = row;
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
      <DetailSection title={t('partners.returns.pickupHeading')}>
        <Line label={t('shell.common.status')} value={t(brandReturnPickupStateKey(pickup.status))} />
        <Line label={t('partners.returns.awb')} value={pickup.awb} />
        <Line label={t('partners.returns.courier')} value={pickup.courier_name} />
        <Line label={t('partners.returns.tracking')} value={pickup.tracking_status} />
        {pickup.last_error && (
          <Alert severity="error" data-testid="brand-return-pickup-error">{t('partners.returns.pickupError', { vars: { error: pickup.last_error } })}</Alert>
        )}
      </DetailSection>
      <DetailSection title={t('partners.returns.refundHeading')}>
        <Line label={t('shell.common.status')} value={t(brandReturnRefundStateKey(refund.status))} />
        {refund.status !== 'NONE' && <Line label={t('partners.returns.refundAmount')} value={formatMoney(refund.amount, { decimals: 2 })} />}
        {refund.coins > 0 && <Line label={t('partners.returns.refundCoins')} value={refund.coins} />}
        {refund.status === 'FAILED' && refund.error && <Alert severity="error" data-testid="brand-return-refund-error">{refund.error}</Alert>}
      </DetailSection>
      <DetailSection title={t('partners.returns.historyHeading')}>
        {row.events.map((event) => (
          <Box key={`${event.status}-${event.at}`}>
            <Typography variant="body2">{t(brandReturnStatus(event.status).key)} · {formatDateTime(event.at)}</Typography>
            {(event.note || event.by) && (
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{[event.note, event.by].filter(Boolean).join(' — ')}</Typography>
            )}
          </Box>
        ))}
      </DetailSection>
    </Stack>
  );
}
