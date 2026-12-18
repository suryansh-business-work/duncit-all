import { Alert, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { useDateFormat } from '@duncit/app-settings';
import { usePlanCopy } from './copy';
import type { PlanStatus } from './plans.documents';

/** Which plan the venue is on, until when, and whether a chosen plan still waits for its money. */
export default function PlanStatusCard({ status }: Readonly<{ status: PlanStatus }>) {
  const { t } = usePlanCopy();
  const { formatDate } = useDateFormat();
  const name = (plan: string) => t(`venuePlans.plans.${plan}.name`);
  return (
    <Card variant="outlined" data-testid="plan-status">
      <CardContent>
        <Typography variant="overline" color="text.secondary">
          {t('venuePlans.status.current')}
        </Typography>
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="h4" component="p" sx={{ fontWeight: 800 }}>
            {name(status.plan)}
          </Typography>
          {typeof status.days_left === 'number' ? (
            <Chip size="small" color={status.days_left <= 30 ? 'warning' : 'success'} label={t('venuePlans.status.daysLeft', { vars: { days: status.days_left } })} />
          ) : null}
        </Stack>
        <Typography color="text.secondary">
          {status.status === 'ACTIVE' ? t('venuePlans.status.endsOn', { vars: { date: formatDate(status.ends_at) } }) : t(`venuePlans.plans.${status.plan}.tagline`)}
        </Typography>
        {status.status === 'EXPIRED' && status.last_plan ? (
          <Alert severity="warning" sx={{ mt: 1.5 }}>
            {t('venuePlans.status.ended', { vars: { plan: name(status.last_plan), date: formatDate(status.ends_at) } })}
          </Alert>
        ) : null}
        {status.payment_pending && status.requested_plan ? (
          <Alert severity="info" sx={{ mt: 1.5 }}>
            {t('venuePlans.status.pending', { vars: { plan: name(status.requested_plan) } })}
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}
