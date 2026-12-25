import type { ReactNode } from 'react';
import { Box, Card, CardContent, Stack, Typography } from '@mui/material';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
import LocalFireDepartmentIcon from '@mui/icons-material/LocalFireDepartment';
import PlayCircleOutlinedIcon from '@mui/icons-material/PlayCircleOutlined';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SdStorageIcon from '@mui/icons-material/SdStorage';
import TodayIcon from '@mui/icons-material/Today';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import { formatCount, formatHours, formatMinutes, formatStorage } from '../../lib/format';
import type { LearningDashboard } from '../../lib/types';
import CompletionRing from './CompletionRing';

const TILES_SX = { display: 'grid', gap: 2, flex: 1, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' } } as const;

function Tile({ id, label, value, hint, icon }: Readonly<{ id: string; label: string; value: string; hint?: string; icon: ReactNode }>) {
  return <StatCard testId={`hero-${id}`} label={label} value={value} hint={hint} icon={icon} iconPlacement="start" valueVariant="h5" />;
}

/** The headline: the completion ring, then videos done, time watched, content volume, streak and today. */
export default function HeroStats({ dashboard }: Readonly<{ dashboard: LearningDashboard }>) {
  const { t } = useTranslation();
  const total = formatCount(dashboard.videos_total);
  return (
    <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
      <Card variant="outlined" sx={{ borderRadius: 2 }}>
        <CardContent sx={{ display: 'flex', alignItems: 'center', gap: 2, flexDirection: { xs: 'row', md: 'column' }, justifyContent: 'center', height: 1 }}>
          <CompletionRing percent={dashboard.percent_complete} label={t('learning.hero.ringLabel', { vars: { done: dashboard.videos_completed, total: dashboard.videos_total } })} />
          <Box>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {t('learning.hero.overall')}
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary' }}>
              {t('learning.hero.overallHint', { vars: { done: formatCount(dashboard.videos_completed), total } })}
            </Typography>
          </Box>
        </CardContent>
      </Card>
      <Box sx={TILES_SX}>
        <Tile id="completed" label={t('learning.hero.completed')} value={`${formatCount(dashboard.videos_completed)} / ${total}`} icon={<CheckCircleOutlinedIcon color="success" />} />
        <Tile
          id="progress"
          label={t('learning.hero.inProgress')}
          value={formatCount(dashboard.videos_in_progress)}
          hint={t('learning.hero.inProgressHint')}
          icon={<PlayCircleOutlinedIcon color="primary" />}
        />
        <Tile
          id="hours"
          label={t('learning.hero.hours')}
          value={formatHours(dashboard.hours_watched)}
          hint={t('learning.hero.hoursHint', { vars: { total: formatHours(dashboard.hours_total_content) } })}
          icon={<ScheduleIcon color="primary" />}
        />
        <Tile id="volume" label={t('learning.hero.volume')} value={formatStorage(dashboard.bytes_total) ?? t('learning.video.sizeUnknown')} hint={t('learning.hero.volumeHint')} icon={<SdStorageIcon color="primary" />} />
        <Tile
          id="streak"
          label={t('learning.hero.streak')}
          value={t('learning.hero.days', { count: dashboard.streak_days })}
          hint={t('learning.hero.streakHint', { vars: { longest: dashboard.longest_streak_days, active: dashboard.active_days } })}
          icon={<LocalFireDepartmentIcon color="warning" />}
        />
        <Tile id="today" label={t('learning.hero.today')} value={formatMinutes(dashboard.today_minutes)} icon={<TodayIcon color="primary" />} />
      </Box>
    </Stack>
  );
}
