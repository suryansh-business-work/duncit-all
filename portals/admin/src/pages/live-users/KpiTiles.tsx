import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import type { LiveUsersSignupPlatform } from '@duncit/gql-types';
import { figureOf, figureText } from '../../../../analytics/src/pages/app-downloads/labels';
import type { LiveUsersDashboard } from './documents';
import { count, growthColor, growthText } from './format';
import { PLATFORM_LABEL, RANGE_LABEL } from './labels';

interface Props {
  dashboard: LiveUsersDashboard;
  tv?: boolean;
}

function Tile({ label, value, hint, valueColor, tv, id }: Readonly<{ label: string; value: ReactNode; hint?: ReactNode; valueColor?: string; tv: boolean; id: string }>) {
  return (
    <Box data-testid={`live-kpi-${id}`} sx={{ minWidth: 0 }}>
      <StatCard
        label={label}
        value={value}
        hint={hint}
        valueColor={valueColor}
        valueNoWrap
        valueSx={{ typography: tv ? 'h3' : 'h4', fontWeight: 700 }}
        labelSx={tv ? { typography: 'subtitle1' } : undefined}
        hintSx={tv ? { typography: 'body1' } : undefined}
      />
    </Box>
  );
}

const MEMBER_PLATFORMS: LiveUsersSignupPlatform[] = ['ANDROID', 'IOS', 'MWEB'];

/** The headline figures, then each platform's registrations and store downloads. */
export default function KpiTiles({ dashboard, tv = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const { registrations, active_now: active, downloads } = dashboard;
  const minutes = active.window_minutes;
  const storeFigures = downloads?.range.platforms.map((share) => share.store) ?? [];
  const platformName = (platform: LiveUsersSignupPlatform) => t(PLATFORM_LABEL[platform]);

  return (
    <Box
      sx={{ display: 'grid', gap: { xs: 1.5, md: 2 }, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(5, minmax(0, 1fr))' } }}
      data-testid="live-kpis"
    >
      <Tile id="total" tv={tv} label={t('admin.liveUsers.kpi.total')} value={count(registrations.total)} hint={t('admin.liveUsers.kpi.totalHint')} />
      <Tile id="in-range" tv={tv} label={t('admin.liveUsers.kpi.inRange')} value={count(registrations.in_range)} hint={t(RANGE_LABEL[dashboard.range])} />
      <Tile id="today" tv={tv} label={t('admin.liveUsers.kpi.today')} value={count(registrations.today)} />
      <Tile
        id="active"
        tv={tv}
        label={t('admin.liveUsers.kpi.activeNow')}
        value={count(active.people)}
        valueColor="success.main"
        hint={t(active.visitors_included ? 'admin.liveUsers.kpi.activeHint' : 'admin.liveUsers.kpi.activeMembersHint', { vars: { minutes } })}
      />
      <Tile
        id="growth"
        tv={tv}
        label={t('admin.liveUsers.kpi.growth')}
        value={growthText(registrations.growth_pct)}
        valueColor={growthColor(registrations.growth_pct)}
        hint={t(registrations.growth_pct === null || registrations.growth_pct === undefined ? 'admin.liveUsers.kpi.noCompare' : 'admin.liveUsers.kpi.growthHint')}
      />
      {MEMBER_PLATFORMS.map((platform) => {
        const row = dashboard.platforms.find((item) => item.platform === platform);
        return (
          <Tile
            key={platform}
            id={`registrations-${platform.toLowerCase()}`}
            tv={tv}
            label={t('admin.liveUsers.kpi.registrations', { vars: { platform: platformName(platform) } })}
            value={count(row?.total ?? 0)}
            hint={t('admin.liveUsers.kpi.platformHint', { vars: { count: count(row?.in_range ?? 0), active: count(row?.active_now ?? 0) } })}
          />
        );
      })}
      {downloads &&
        (['ANDROID', 'IOS'] as const).map((platform) => {
          const latest = figureOf(downloads.today.latest_reported, platform);
          return (
            <Tile
              key={`downloads-${platform}`}
              id={`downloads-${platform.toLowerCase()}`}
              tv={tv}
              label={t('admin.liveUsers.kpi.downloads', { vars: { platform: platformName(platform) } })}
              value={figureText(figureOf(storeFigures, platform), 'downloads', t, count) || count(null)}
              hint={t('admin.liveUsers.kpi.downloadsLatest', { vars: { value: figureText(latest, 'downloads', t, count) || count(null) } })}
            />
          );
        })}
    </Box>
  );
}
