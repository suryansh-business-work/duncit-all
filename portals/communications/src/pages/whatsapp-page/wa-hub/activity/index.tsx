import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, MenuItem, Skeleton, Stack, TextField, Typography } from '@mui/material';
import CurrencyRupeeIcon from '@mui/icons-material/CurrencyRupee';
import DoneAllIcon from '@mui/icons-material/DoneAll';
import GroupAddIcon from '@mui/icons-material/GroupAdd';
import ReportGmailerrorredIcon from '@mui/icons-material/ReportGmailerrorred';
import SendIcon from '@mui/icons-material/Send';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import { useTranslation } from '@duncit/app-settings';
import { StatCard } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';
import { waMoney } from '../../helpers';
import { useWaCurrency } from '../../useWaCurrency';
import { PROVIDER_LABEL, labelOf } from '../labels';
import { WHATSAPP_ACTIVITY } from '../queries';
import ActivityDailyChart from './ActivityDailyChart';
import LogTables from './LogTables';
import SummaryTables from './SummaryTables';

const RANGES = ['7', '30', '90', '365'] as const;
const DAY_MS = 86_400_000;
const GRID = { display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } } as const;

/** Everything Duncit sent over WhatsApp in a period, from every place that sends, and what was done to groups. */
export default function WaActivity() {
  const { t } = useTranslation();
  const currency = useWaCurrency();
  const [days, setDays] = useState<string>('30');
  // A whole number of days back from now; the server clamps it to a year.
  const [now] = useState(() => Date.now());
  const variables = { from: new Date(now - Number(days) * DAY_MS).toISOString(), to: new Date(now).toISOString() };
  const { data, loading, error } = useQuery(WHATSAPP_ACTIVITY, { variables, fetchPolicy: 'cache-and-network' });
  const activity = data?.whatsappActivity;
  const rangeLabel: Record<string, string> = {
    '7': t('marketing.whatsappCampaigns.last7Days'),
    '30': t('marketing.whatsappCampaigns.last30Days'),
    '90': t('marketing.whatsappCampaigns.last90Days'),
    '365': t('marketing.waHub.lastYear'),
  };
  const created = activity?.group_actions.find((row) => row.action === 'CREATED')?.count ?? 0;

  return (
    <Stack spacing={3} data-testid="wa-hub-activity">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Box>
          <Typography variant="h6" component="h2">
            {t('marketing.waHub.activityTitle')}
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', maxWidth: 720 }}>
            {t('marketing.waHub.activityHint')}
          </Typography>
        </Box>
        <TextField select size="small" label={t('marketing.waHub.range')} value={days} onChange={(event) => setDays(event.target.value)} sx={{ minWidth: 180 }}>
          {RANGES.map((range) => (
            <MenuItem key={range} value={range}>
              {rangeLabel[range]}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      {error && <Alert severity="error">{parseApiError(error)}</Alert>}
      {!activity && loading && <Skeleton variant="rounded" height={240} />}
      {activity && (
        <>
          <Box sx={GRID}>
            <StatCard label={t('marketing.waHub.kpiTotal')} value={activity.totals.total} icon={<WhatsAppIcon />} />
            <StatCard label={t('marketing.waHub.kpiSent')} value={activity.totals.sent} icon={<SendIcon />} />
            <StatCard label={t('marketing.waHub.kpiFailed')} value={activity.totals.failed} icon={<ReportGmailerrorredIcon />} />
            <StatCard label={t('marketing.waHub.kpiSkipped')} value={activity.totals.skipped} icon={<ReportGmailerrorredIcon />} />
            <StatCard label={t('marketing.waHub.kpiDelivered')} value={activity.totals.delivered} icon={<DoneAllIcon />} />
            <StatCard label={t('marketing.waHub.kpiRead')} value={activity.totals.read} icon={<DoneAllIcon />} />
            <StatCard label={t('marketing.waHub.kpiCost')} value={waMoney(activity.totals.cost, currency)} icon={<CurrencyRupeeIcon />} />
            <StatCard label={t('marketing.waHub.kpiGroupsCreated')} value={created} icon={<GroupAddIcon />} />
          </Box>
          <Box sx={GRID}>
            {activity.by_provider.map((row) => (
              <StatCard key={row.provider} label={labelOf(PROVIDER_LABEL, row.provider, t)} value={`${row.sent} / ${row.total}`} icon={<WhatsAppIcon />} />
            ))}
          </Box>
          <ActivityDailyChart days={activity.daily} />
          <SummaryTables activity={activity} currency={currency} />
        </>
      )}
      <LogTables />
    </Stack>
  );
}
