import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Card, CardContent, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { fireAndForget, type LevelFns } from '@duncit/logs';
import { venuePlanRupees } from '@duncit/utils';
import Figure from '../../insights/Figure';
import { usePlanCopy } from '../copy';
import PlanState from '../PlanState';
import { VENUE_PLAN_USAGE, type PlanUsage } from '../plans.documents';
import PlanAiCost from './PlanAiCost';

const PERIODS = ['30', '90', '365'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

const FIGURES: readonly (readonly [field: keyof PlanUsage, label: string, money?: boolean])[] = [
  ['pos_bills', 'posBills'],
  ['pos_sales_paise', 'posSales', true],
  ['qr_orders', 'qrOrders'],
  ['qr_sales_paise', 'qrSales', true],
  ['visitors_in', 'visitorsIn'],
  ['visitors_out', 'visitorsOut'],
  ['staff_tasks', 'staffTasks'],
  ['tables', 'tables'],
  ['devices', 'devices'],
  ['cameras', 'cameras'],
];

/** How much a venue used what it has over a period, and what its AI cost Duncit. Staff only. */
export default function PlanUsageCard({ venueId, logger }: Readonly<{ venueId: string; logger: LevelFns }>) {
  const { t } = usePlanCopy();
  const [days, setDays] = useState<string>(PERIODS[0]);
  const range = useMemo(() => {
    const to = new Date();
    return { from: new Date(to.getTime() - Number(days) * DAY_MS).toISOString(), to: to.toISOString() };
  }, [days]);
  const { data, error, refetch } = useQuery(VENUE_PLAN_USAGE, { variables: { venue_id: venueId, ...range }, fetchPolicy: 'network-only' });
  const usage = data?.venuePlanUsage;
  const read = (field: keyof PlanUsage, money?: boolean) => {
    const value = Number(usage?.[field]);
    return money ? venuePlanRupees(value) : value;
  };
  return (
    <Card variant="outlined" data-testid="plan-usage-card">
      <CardContent>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between', mb: 2 }}>
          <div>
            <Typography variant="h6" component="h2">
              {t('venuePlans.console.usageHeading')}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {t('venuePlans.console.usageIntro')}
            </Typography>
          </div>
          <TextField select size="small" label={t('venuePlans.console.period')} value={days} onChange={(event) => setDays(event.target.value)} sx={{ minWidth: 180 }}>
            {PERIODS.map((period) => (
              <MenuItem key={period} value={period}>
                {t(`venuePlans.console.periods.${period}`)}
              </MenuItem>
            ))}
          </TextField>
        </Stack>
        <PlanState
          loading={!usage}
          error={usage ? undefined : error}
          failedKey="venuePlans.console.usageFailed"
          onRetry={() => fireAndForget(refetch(), logger, 'venue-plan', 'usage')}
          testId="plan-usage"
        >
          {usage ? (
            <>
              <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                {FIGURES.map(([field, label, money]) => (
                  <Figure key={field} label={t(`venuePlans.console.${label}`)} value={read(field, money)} testId={`plan-usage-${label}`} />
                ))}
              </Stack>
              <PlanAiCost usage={usage} />
            </>
          ) : null}
        </PlanState>
      </CardContent>
    </Card>
  );
}
