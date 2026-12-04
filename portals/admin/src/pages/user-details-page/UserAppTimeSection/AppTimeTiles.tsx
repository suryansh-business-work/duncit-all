import { Box, Stack, Typography } from '@mui/material';
import type { UserAppTime } from '@duncit/gql-types';
import { formatDay, formatElapsedMs } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';

const GRID = { display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } } as const;

/** Each platform's words, written out so the localization gate sees every key. */
const PLATFORM_COPY: Readonly<Record<string, string>> = {
  ios: 'admin.timeInApp.platformIos',
  android: 'admin.timeInApp.platformAndroid',
  web: 'admin.timeInApp.platformWeb',
  mweb: 'admin.timeInApp.platformMweb',
};

interface Tile {
  key: string;
  label: string;
  value: number | null | undefined;
  hint?: string;
}

/** The member's time as tiles: recent days, this month, the averages and lifetime, then where it was spent. */
export default function AppTimeTiles({ time }: Readonly<{ time: UserAppTime }>) {
  const { t } = useTranslation();
  const tiles: Tile[] = [
    { key: 'today', label: t('admin.timeInApp.today'), value: time.today_ms },
    { key: 'last7', label: t('admin.timeInApp.last7Days'), value: time.last_7_days_ms },
    { key: 'last30', label: t('admin.timeInApp.last30Days'), value: time.last_30_days_ms },
    { key: 'month', label: t('admin.timeInApp.thisMonth'), value: time.this_month_ms },
    {
      key: 'daily',
      label: t('admin.timeInApp.avgPerDay'),
      value: time.avg_per_active_day_ms,
      hint: t('admin.timeInApp.activeDaysOf30', { vars: { days: time.active_days_30 } }),
    },
    { key: 'session', label: t('admin.timeInApp.avgPerSession'), value: time.avg_session_ms, hint: t('admin.timeInApp.last30Hint') },
    { key: 'monthly', label: t('admin.timeInApp.avgPerMonth'), value: time.avg_per_active_month_ms, hint: t('admin.timeInApp.last12Hint') },
    {
      key: 'lifetime',
      label: t('admin.timeInApp.lifetime'),
      value: time.lifetime_ms,
      hint: time.first_day ? t('admin.timeInApp.since', { vars: { day: formatDay(time.first_day) } }) : undefined,
    },
  ];
  return (
    <Stack spacing={1.5}>
      <Box sx={GRID}>
        {tiles.map((tile) => (
          <StatCard
            key={tile.key}
            testId={`admin-user-app-time-${tile.key}`}
            label={tile.label}
            labelVariant="caption"
            value={tile.value === null || tile.value === undefined ? t('admin.timeInApp.none') : formatElapsedMs(tile.value)}
            valueVariant="h6"
            hint={tile.hint}
          />
        ))}
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="admin-user-app-time-lifetime-facts">
        {t('admin.timeInApp.lifetimeFacts', {
          vars: {
            sessions: time.lifetime_sessions,
            days: time.lifetime_active_days,
            average: formatElapsedMs(time.avg_per_active_day_lifetime_ms),
          },
        })}
      </Typography>
      {time.platforms.length > 0 && (
        <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }} data-testid="admin-user-app-time-platforms">
          {time.platforms.map((share) => (
            <Typography key={share.key} variant="body2">
              {t('admin.timeInApp.platformShare', {
                vars: { platform: PLATFORM_COPY[share.key] ? t(PLATFORM_COPY[share.key]) : share.key, time: formatElapsedMs(share.time_ms) },
              })}
            </Typography>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
