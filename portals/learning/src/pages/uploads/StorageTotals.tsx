import { useMemo } from 'react';
import { useQuery } from '@apollo/client/react';
import { Alert, Box, Skeleton } from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import SdStorageIcon from '@mui/icons-material/SdStorage';
import VideoLibraryOutlinedIcon from '@mui/icons-material/VideoLibraryOutlined';
import { useTranslation } from '@duncit/shell';
import { StatCard } from '@duncit/ui';
import { formatCount, formatGigabytes, formatHours, secondsToHours } from '../../lib/format';
import { STAFF_LEARNING_PORTALS } from '../../lib/queries';
import type { StaffLearningPortalsData } from '../../lib/types';

const GRID_SX = { display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(1, 1fr)', sm: 'repeat(3, 1fr)' } } as const;

/** What is stored: the videos, their hours and their size, added up over every console. */
export default function StorageTotals() {
  const { t } = useTranslation();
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
  return (
    <Box component="section" aria-label={t('learning.uploads.storageTitle')} sx={GRID_SX}>
      <StatCard testId="storage-videos" label={t('learning.uploads.storageVideos')} value={formatCount(totals.videos)} icon={<VideoLibraryOutlinedIcon color="primary" />} iconPlacement="start" valueVariant="h5" />
      <StatCard testId="storage-hours" label={t('learning.uploads.storageHours')} value={formatHours(secondsToHours(totals.seconds))} icon={<ScheduleIcon color="primary" />} iconPlacement="start" valueVariant="h5" />
      <StatCard testId="storage-size" label={t('learning.uploads.storageSize')} value={formatGigabytes(totals.bytes)} icon={<SdStorageIcon color="primary" />} iconPlacement="start" valueVariant="h5" />
    </Box>
  );
}
