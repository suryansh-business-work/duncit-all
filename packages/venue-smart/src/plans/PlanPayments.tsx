import { Card, CardContent, Chip, Divider, Stack, Typography, type ChipProps } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { usePlanCopy } from './copy';
import { billRupees } from './PlanBill';
import type { PlanPayment } from './plans.documents';

const TONE: Record<PlanPayment['status'], ChipProps['color']> = { PAID: 'success', PENDING: 'warning', REVIEW: 'error' };

/** Every payment for the venue's plans, newest first: what, how, the reference and the year it bought. */
export default function PlanPayments({ payments }: Readonly<{ payments: readonly PlanPayment[] }>) {
  const { t } = usePlanCopy();
  const { formatDate } = useDateFormat();
  return (
    <Card variant="outlined" data-testid="plan-payments">
      <CardContent>
        <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
          {t('venuePlans.payments.heading')}
        </Typography>
        {payments.length === 0 ? <Typography color="text.secondary">{t('venuePlans.payments.empty')}</Typography> : null}
        <Stack component="ul" divider={<Divider component="li" aria-hidden />} spacing={1.5} sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {payments.map((row) => (
            <li key={row.id} data-testid={`plan-payment-${row.id}`}>
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <Typography sx={{ fontWeight: 700 }}>
                  {t(`venuePlans.plans.${row.plan}.name`)} · {billRupees(row.total_paise)}
                </Typography>
                <Chip size="small" color={TONE[row.status]} label={t(`venuePlans.payments.statuses.${row.status}`)} />
              </Stack>
              <Typography variant="body2" color="text.secondary">
                {formatDate(row.paid_at ?? row.created_at)} · {t(`venuePlans.payments.methods.${row.method}`)}
                {row.reference ? ` · ${t('venuePlans.payments.reference', { vars: { ref: row.reference } })}` : ''}
              </Typography>
              {row.starts_at && row.ends_at ? (
                <Typography variant="body2" color="text.secondary">
                  {t('venuePlans.payments.period', { vars: { from: formatDate(row.starts_at), to: formatDate(row.ends_at) } })}
                </Typography>
              ) : null}
              {row.note ? <Typography variant="body2">{row.note}</Typography> : null}
            </li>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );
}
