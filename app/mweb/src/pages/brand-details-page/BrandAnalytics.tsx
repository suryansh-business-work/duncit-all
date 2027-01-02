import { useState } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Avatar, Box, Chip, Divider, Stack, Typography } from '@mui/material';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import Inventory2RoundedIcon from '@mui/icons-material/Inventory2Rounded';
import { radii } from '@duncit/auth-tokens';
import { fireAndForget, logs } from '@duncit/logs';
import {
  BRAND_ANALYTICS_WINDOWS,
  DEFAULT_BRAND_ANALYTICS_WINDOW,
  brandAnalyticsTiles,
  brandTrendSummary,
  formatCount,
  formatINR,
  parseApiError,
  trendBarPercents,
  type BrandAnalyticsWindow,
} from '@duncit/utils';
import { SURFACE_SX } from '../../theme';
import { useTranslation } from '../../i18n/useTranslation';
import { useDateFormat } from '../../utils/dateFormat';
import DeskBody from '../brand-studio-shared/DeskBody';
import { BRAND_ANALYTICS, type BrandAnalyticsAnswer } from './console-queries';

const CARD_SX = { ...SURFACE_SX, p: 2 };

function Heading({ text }: Readonly<{ text: string }>) {
  return <Typography component="h2" variant="subtitle1" sx={{ fontWeight: 700 }}>{text}</Typography>;
}

/** Orders per day as plain bars, each scaled to the busiest; one image, described in a sentence. */
function TrendBars({ analytics }: Readonly<{ analytics: BrandAnalyticsAnswer }>) {
  const { t } = useTranslation();
  const percents = trendBarPercents(analytics.trend);
  return (
    <Stack spacing={1.5} sx={CARD_SX}>
      <Heading text={t('shell.brandConsole.trendTitle')} />
      <Box
        role="img"
        aria-label={brandTrendSummary(t, analytics)}
        data-testid="brand-analytics-trend"
        sx={{ display: 'flex', alignItems: 'flex-end', gap: 0.25, height: (theme) => theme.spacing(15), borderBottom: 1, borderColor: 'divider' }}
      >
        {analytics.trend.map(({ date }, index) => (
          <Box key={date} sx={{ flex: 1, height: `${percents[index]}%`, bgcolor: 'primary.main', borderRadius: `${radii.xs}px ${radii.xs}px 0 0` }} />
        ))}
      </Box>
    </Stack>
  );
}

function TopProducts({ analytics }: Readonly<{ analytics: BrandAnalyticsAnswer }>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1.5} sx={CARD_SX} divider={<Divider />} data-testid="brand-analytics-top">
      <Heading text={t('shell.brandConsole.topTitle')} />
      {analytics.top_products.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{t('shell.brandConsole.topEmpty')}</Typography>
      )}
      {analytics.top_products.map((product) => (
        <Stack key={product.product_id} direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Avatar aria-hidden sx={{ bgcolor: 'action.hover', color: 'primary.main' }}>
            <Inventory2RoundedIcon fontSize="small" />
          </Avatar>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>{product.name}</Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {[
                [t('shell.brandConsole.colUnits'), formatCount(product.units_sold)],
                [t('shell.brandConsole.colGross'), formatINR(product.gross_revenue)],
                [t('shell.brandConsole.colNet'), formatINR(product.net_earnings)],
              ].map(([label, value]) => `${label}: ${value}`).join(' · ')}
            </Typography>
          </Box>
        </Stack>
      ))}
    </Stack>
  );
}

function Report({ analytics }: Readonly<{ analytics: BrandAnalyticsAnswer }>) {
  const { t } = useTranslation();
  const { formatDate } = useDateFormat();
  return (
    <Stack spacing={2}>
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="brand-analytics-since">
        {t('shell.brandConsole.analyticsSince', { vars: { date: formatDate(analytics.since) } })}
      </Typography>
      {analytics.orders === 0 && (
        <Alert severity="info" data-testid="brand-analytics-none">
          {t('shell.brandConsole.analyticsEmpty', { vars: { days: analytics.days } })}
        </Alert>
      )}
      <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' } }}>
        {brandAnalyticsTiles(t, analytics).map((tile) => (
          <Box key={tile.id} sx={{ ...SURFACE_SX, p: 2, minWidth: 0 }} data-testid={`brand-analytics-tile-${tile.id}`}>
            <Typography variant="caption" component="p" sx={{ color: 'text.secondary', fontWeight: 600 }}>{tile.label}</Typography>
            <Typography variant="h6" component="p" sx={{ fontWeight: 800 }}>{tile.value}</Typography>
          </Box>
        ))}
      </Box>
      <TrendBars analytics={analytics} />
      <TopProducts analytics={analytics} />
    </Stack>
  );
}

/** A brand's sales over 7, 30 or 90 days. The server does every sum. Native twin: brand-list/BrandAnalytics. */
export default function BrandAnalytics({ brandId }: Readonly<{ brandId: string }>) {
  const { t } = useTranslation();
  const [days, setDays] = useState<BrandAnalyticsWindow>(DEFAULT_BRAND_ANALYTICS_WINDOW);
  const result = useQuery(BRAND_ANALYTICS, { variables: { id: brandId, days }, fetchPolicy: 'cache-and-network' });
  // Another window keeps the last figures up until its own arrive.
  const analytics = result.data?.brandAnalytics ?? result.previousData?.brandAnalytics ?? null;
  const failure = result.error ? parseApiError(result.error, t('shell.brandConsole.analyticsLoadFailed')) : null;
  return (
    <Stack spacing={2} data-testid="brand-analytics">
      <Stack direction="row" role="group" aria-label={t('shell.brandConsole.windowLabel')} sx={{ gap: 1, flexWrap: 'wrap' }}>
        {BRAND_ANALYTICS_WINDOWS.map((window) => (
          <Chip
            key={window}
            label={t('shell.brandConsole.windowDays', { vars: { days: window } })}
            color={days === window ? 'primary' : 'default'}
            variant="filled"
            aria-pressed={days === window}
            onClick={() => setDays(window)}
            data-testid={`brand-analytics-window-${window}`}
          />
        ))}
      </Stack>
      {failure && analytics && <Alert severity="error" data-testid="brand-analytics-stale">{failure}</Alert>}
      <DeskBody
        loading={result.loading}
        error={failure}
        empty={!analytics}
        emptyTitle={t('shell.brandConsole.analyticsTitle')}
        emptyIcon={<BarChartRoundedIcon />}
        onRetry={() => fireAndForget(result.refetch(), logs.mWeb, 'BrandDetailsPage', 'analytics')}
        testId="brand-analytics"
      >
        {analytics && <Report analytics={analytics} />}
      </DeskBody>
    </Stack>
  );
}
