import { useMemo, useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, MenuItem, Skeleton, Stack, TextField } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import { waMoney } from '../helpers';
import { useWaCurrency } from '../useWaCurrency';
import DeliveryBreakdown from './DeliveryBreakdown';
import DeliveryDailyChart from './DeliveryDailyChart';
import { percent } from './deliveryHelpers';
import { WHATSAPP_DELIVERY_STATS } from './queries';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Both providers, or one. */
const PROVIDERS = ['', 'AISENSY', 'OPENWA'] as const;
const PROVIDER_NAMES: Record<string, string> = { AISENSY: 'AiSensy', OPENWA: 'OpenWA' };

const TILE = { labelVariant: 'caption', sx: { height: '100%' } } as const;

/**
 * The delivery funnel for a window: attempts → accepted → delivered → read →
 * replied, what failed and why, and what it cost. Counts come from the same
 * records as the log below, so the two can never disagree.
 */
export default function DeliveryStats() {
  const { t } = useTranslation();
  const currency = useWaCurrency();
  const [days, setDays] = useState<string>('7');
  const [provider, setProvider] = useState<string>('');
  // Fixed per choice, so a re-render does not ask for a new window every time.
  const from = useMemo(() => new Date(Date.now() - Number(days) * DAY_MS).toISOString(), [days]);
  const { data, loading, error } = useQuery(WHATSAPP_DELIVERY_STATS, {
    variables: { from, to: null, provider: provider || null },
    fetchPolicy: 'cache-and-network',
  });
  const stats = data?.whatsappDeliveryStats;
  const total = stats?.total;

  const tiles = total
    ? [
        [t('waDelivery.stats.attempts'), String(total.attempts)],
        [t('waDelivery.stats.accepted'), String(total.accepted)],
        [t('waDelivery.stats.delivered'), String(total.delivered)],
        [t('waDelivery.stats.read'), String(total.read)],
        [t('waDelivery.stats.replied'), String(total.replied)],
        [t('waDelivery.stats.failed'), String(total.failed + total.not_sent)],
        [t('waDelivery.stats.pending'), String(total.pending)],
        [t('waDelivery.stats.unknown'), String(total.unknown)],
        [t('waDelivery.stats.deliveryRate'), percent(t, total.delivery_rate)],
        [t('waDelivery.stats.readRate'), percent(t, total.read_rate)],
        [t('waDelivery.stats.failureRate'), percent(t, total.failure_rate)],
        [t('waDelivery.stats.estimatedCost'), waMoney(total.estimated_cost, currency)],
        [t('waDelivery.stats.actualCost'), stats.actual_cost == null ? t('waDelivery.stats.notReported') : waMoney(stats.actual_cost, currency)],
      ]
    : [];

  return (
    <Stack spacing={2} sx={{ mb: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField select size="small" label={t('waDelivery.stats.window')} value={days} onChange={(event) => setDays(event.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="7">{t('marketing.whatsappCampaigns.last7Days')}</MenuItem>
          <MenuItem value="30">{t('marketing.whatsappCampaigns.last30Days')}</MenuItem>
          <MenuItem value="90">{t('marketing.whatsappCampaigns.last90Days')}</MenuItem>
        </TextField>
        <TextField select size="small" label={t('waDelivery.column.provider')} value={provider} onChange={(event) => setProvider(event.target.value)} sx={{ minWidth: 180 }}>
          {PROVIDERS.map((value) => (
            <MenuItem key={value || 'all'} value={value}>
              {PROVIDER_NAMES[value] ?? t('waDelivery.allProviders')}
            </MenuItem>
          ))}
        </TextField>
      </Stack>

      {error && <Alert severity="error">{t('waDelivery.stats.loadFailed')}</Alert>}
      {loading && !stats && <Skeleton variant="rounded" height={120} />}

      {stats && (
        <>
          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)', lg: 'repeat(7, 1fr)' } }}>
            {tiles.map(([label, value]) => (
              <StatCard key={label} label={label} value={value} {...TILE} />
            ))}
          </Box>
          <DeliveryDailyChart days={stats.daily} />
          <DeliveryBreakdown failures={stats.failure_reasons} campaigns={stats.campaigns} currency={currency} />
        </>
      )}
    </Stack>
  );
}

