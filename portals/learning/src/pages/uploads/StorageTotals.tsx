import { useMemo, type ReactNode } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Skeleton, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SdStorageIcon from '@mui/icons-material/SdStorage';
import VideoLibraryOutlinedIcon from '@mui/icons-material/VideoLibraryOutlined';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import { formatCount, formatHours, formatStorage, secondsToHours } from '../../lib/format';
import { STAFF_LEARNING_PORTALS } from '../../lib/queries';
import type { StaffLearningPortalsData } from '../../lib/types';

// Three across on a phone too, so the totals stay a short strip above the table.
const GRID_SX = { display: 'grid', gap: { xs: 1, sm: 2 }, gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' } as const;

/** What the consoles hold: the published videos (one per video, both languages), their hours and their size. */
export default function StorageTotals() {
  const { t } = useTranslation();
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('sm'));
  const { data, loading, error } = useQuery<StaffLearningPortalsData>(STAFF_LEARNING_PORTALS);
  const totals = useMemo(() => {
    const portals = data?.staffLearningPortals ?? [];
    return {
      videos: portals.reduce((sum, entry) => sum + entry.count, 0),
      seconds: portals.reduce((sum, entry) => sum + (entry.total_seconds ?? 0), 0),
      bytes: portals.reduce((sum, entry) => sum + (entry.total_bytes ?? 0), 0),
    };
  }, [data]);

  if (error) return <Alert severity="warning">{t('learning.uploads.storageFailed')}</Alert>;
  if (loading && !data) return <Skeleton variant="rounded" height={96} />;
  const tile = { iconPlacement: 'start', valueVariant: compact ? 'h6' : 'h5' } as const;
  const icon = (node: ReactNode) => (compact ? undefined : node);
  return (
    <Stack spacing={0.5} component="section" aria-label={t('learning.uploads.storageTitle')}>
      <Box sx={GRID_SX}>
        <StatCard testId="storage-videos" label={t('learning.uploads.storageVideos')} value={formatCount(totals.videos)} icon={icon(<VideoLibraryOutlinedIcon color="primary" />)} {...tile} />
        <StatCard testId="storage-hours" label={t('learning.uploads.storageHours')} value={formatHours(secondsToHours(totals.seconds))} icon={icon(<ScheduleIcon color="primary" />)} {...tile} />
        <StatCard testId="storage-size" label={t('learning.uploads.storageSize')} value={formatStorage(totals.bytes) ?? t('learning.video.sizeUnknown')} icon={icon(<SdStorageIcon color="primary" />)} {...tile} />
      </Box>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t('learning.uploads.storageVideosHint')}
      </Typography>
    </Stack>
  );
}
