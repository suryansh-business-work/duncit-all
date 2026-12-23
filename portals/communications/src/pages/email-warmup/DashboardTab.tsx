import { useQuery } from '@apollo/client/react';
import { Alert, Stack } from '@mui/material';
import AllInboxIcon from '@mui/icons-material/AllInbox';
import FavoriteIcon from '@mui/icons-material/Favorite';
import OutboxIcon from '@mui/icons-material/Outbox';
import ReplyIcon from '@mui/icons-material/Reply';
import ReportIcon from '@mui/icons-material/Report';
import VerifiedIcon from '@mui/icons-material/Verified';
import { DistributionCard, QueryGuard, StatCard } from '@duncit/ui';
import { useTranslation } from '@duncit/app-settings';
import DailyChart from './DailyChart';
import { PLACEMENT_KEYS, healthColor, healthText, labelOf } from './labels';
import { WARMUP_DASHBOARD, type WarmupDashboardData } from './queries';

const TILE_SX = { flex: 1, minWidth: 180 };
const PLACEMENTS = ['INBOX', 'PROMOTIONS', 'OTHER_TAB', 'SPAM', 'NOT_FOUND', 'PENDING'] as const;
const placementField = { INBOX: 'inbox', PROMOTIONS: 'promotions', OTHER_TAB: 'other_tab', SPAM: 'spam', NOT_FOUND: 'not_found', PENDING: 'pending' } as const;

/** Dashboard tab: the pool's health at a glance, the last 7 days of placement and the daily ramp. */
export default function DashboardTab() {
  const { t } = useTranslation();
  const { data, loading, error } = useQuery<{ emailWarmupDashboard: WarmupDashboardData }>(WARMUP_DASHBOARD, { variables: { days: 14 }, fetchPolicy: 'cache-and-network' });
  const d = data?.emailWarmupDashboard;
  return (
    <QueryGuard loading={loading && !d} error={error}>
      {d ? (
        <Stack spacing={2}>
          {d.mailboxes < 2 ? <Alert severity="info">{t('emailWarmup.dashboard.needTwo')}</Alert> : null}
          {d.errors > 0 ? <Alert severity="error">{t('emailWarmup.dashboard.errors', { vars: { count: d.errors } })}</Alert> : null}
          {d.needs_recovery > 0 ? <Alert severity="warning">{t('emailWarmup.dashboard.recovery', { vars: { count: d.needs_recovery } })}</Alert> : null}
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <StatCard
              sx={TILE_SX}
              icon={<FavoriteIcon fontSize="small" />}
              label={t('emailWarmup.dashboard.health')}
              value={healthText(d.average_health)}
              hint={t('emailWarmup.dashboard.healthHint')}
              hintColor={healthColor(d.average_health)}
            />
            <StatCard
              sx={TILE_SX}
              icon={<AllInboxIcon fontSize="small" />}
              label={t('emailWarmup.dashboard.mailboxes')}
              value={`${d.mailboxes} / ${d.max_mailboxes}`}
              hint={t('emailWarmup.dashboard.mailboxesHint', { vars: { warming: d.warming, paused: d.paused } })}
            />
            <StatCard sx={TILE_SX} icon={<VerifiedIcon fontSize="small" />} label={t('emailWarmup.dashboard.ready')} value={d.ready} hint={t('emailWarmup.dashboard.readyHint')} />
            <StatCard sx={TILE_SX} icon={<OutboxIcon fontSize="small" />} label={t('emailWarmup.dashboard.sent')} value={d.week.sent} hint={t('emailWarmup.dashboard.sentHint', { vars: { failed: d.week.failed, skipped: d.week.skipped } })} />
            <StatCard sx={TILE_SX} icon={<ReplyIcon fontSize="small" />} label={t('emailWarmup.dashboard.replies')} value={d.week.replies} hint={t('emailWarmup.dashboard.repliesHint')} />
            <StatCard sx={TILE_SX} icon={<ReportIcon fontSize="small" />} label={t('emailWarmup.dashboard.spam')} value={d.week.spam} hint={t('emailWarmup.dashboard.spamHint')} />
          </Stack>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <DailyChart daily={d.daily} />
            <DistributionCard
              title={t('emailWarmup.dashboard.placement')}
              buckets={PLACEMENTS.map((p) => ({ key: labelOf(t, PLACEMENT_KEYS, p), count: d.week[placementField[p]] })).filter((b) => b.count > 0)}
              emptyText={t('emailWarmup.dashboard.placementEmpty')}
            />
          </Stack>
        </Stack>
      ) : null}
    </QueryGuard>
  );
}
