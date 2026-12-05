import { Chip, Stack, Typography } from '@mui/material';
import FiberManualRecordIcon from '@mui/icons-material/FiberManualRecord';
import RefreshIcon from '@mui/icons-material/Refresh';
import { DuncitIconButton } from '@duncit/buttons';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { STATUS_LOOK } from './labels';
import type { LiveStatus } from './useLiveDashboard';

interface Props {
  status: LiveStatus;
  syncedAt: string | null;
  onRefresh: () => void;
  /** Larger type for a screen read from across the room. */
  tv?: boolean;
}

/** LIVE / Reconnecting / Auto-refresh / Offline, and when the figures on screen were made. */
export default function LiveStatusBar({ status, syncedAt, onRefresh, tv = false }: Readonly<Props>) {
  const { t } = useTranslation();
  const look = STATUS_LOOK[status];
  const synced = syncedAt ? t('admin.liveUsers.status.syncedAt', { vars: { time: formatDateTime(syncedAt) } }) : t('admin.liveUsers.status.notSynced');

  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }} role="status" aria-live="polite" data-testid="live-status">
      <Chip
        icon={<FiberManualRecordIcon fontSize="small" />}
        label={t(look.label)}
        color={look.color}
        variant="outlined"
        size={tv ? 'medium' : 'small'}
        sx={tv ? { typography: 'h6', height: 'auto', py: 0.5 } : undefined}
        data-testid="live-status-chip"
        data-status={status}
      />
      <Typography variant={tv ? 'h6' : 'body2'} sx={{ color: 'text.secondary' }} data-testid="live-synced-at">
        {synced}
      </Typography>
      <DuncitIconButton onClick={onRefresh} aria-label={t('admin.liveUsers.actions.refresh')} size="small" data-testid="live-refresh">
        <RefreshIcon fontSize="small" />
      </DuncitIconButton>
    </Stack>
  );
}
