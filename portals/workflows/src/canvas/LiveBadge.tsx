import { Box, CircularProgress, Tooltip } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ErrorIcon from '@mui/icons-material/Error';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import RemoveCircleOutlinedIcon from '@mui/icons-material/RemoveCircleOutlined';
import { useTranslation } from '@duncit/shell';
import { STEP_STATUS_KEYS } from '../lib/labels';
import type { LiveState } from './graph';

function icon(status: LiveState['status']) {
  if (status === 'RUNNING') return <CircularProgress size={18} aria-hidden />;
  if (status === 'WAITING') return <HourglassTopIcon color="warning" fontSize="small" />;
  if (status === 'SUCCEEDED') return <CheckCircleIcon color="success" fontSize="small" />;
  if (status === 'FAILED' || status === 'INTERRUPTED') return <ErrorIcon color="error" fontSize="small" />;
  return <RemoveCircleOutlinedIcon color="disabled" fontSize="small" />;
}

/** What a step is doing in the run that is shown. */
export default function LiveBadge({ live }: Readonly<{ live: LiveState }>) {
  const { t } = useTranslation();
  const key = STEP_STATUS_KEYS[live.status];
  const label = key ? t(key) : t('workflows.stepStatus.notRun');
  return (
    <Tooltip title={live.message || label}>
      <Box role="img" aria-label={label} sx={{ display: 'flex' }}>
        {icon(live.status)}
      </Box>
    </Tooltip>
  );
}
