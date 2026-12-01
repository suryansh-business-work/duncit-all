import type { ReactNode } from 'react';
import { Paper, Stack, Typography } from '@mui/material';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import DraftsOutlinedIcon from '@mui/icons-material/DraftsOutlined';
import EventRepeatIcon from '@mui/icons-material/EventRepeat';
import LabelOutlinedIcon from '@mui/icons-material/LabelOutlined';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/app-settings';
import { isBusy, isMovable, isPlanned, isWaiting, type Planner, type PlannerPost } from '../planner';

interface Props {
  planner: Planner;
  picked: ReadonlyMap<string, PlannerPost>;
  /** Every post on screen, for Select all. */
  shown: readonly PlannerPost[];
  onPickAll: (posts: readonly PlannerPost[]) => void;
  onClear: () => void;
}

/** What can be done with the ticked posts. Each button works on the ones it applies to, and is off when none of them is. */
export default function BulkBar({ planner, picked, shown, onPickAll, onClear }: Readonly<Props>) {
  const { t } = useTranslation();
  const posts = [...picked.values()].filter((post) => !isBusy(post));
  const movable = posts.filter(isMovable);
  const waiting = posts.filter(isWaiting);
  const planned = posts.filter(isPlanned);

  const button = (label: string, icon: ReactNode, on: readonly PlannerPost[], run: () => void) => (
    <DuncitButton size="small" variant="outlined" startIcon={icon} disabled={on.length === 0} onClick={run}>
      {label}
    </DuncitButton>
  );

  return (
    <Paper
      variant="outlined"
      role="toolbar"
      aria-label={t('marketing.planner.bulkActions')}
      data-testid="planner-bulk-bar"
      sx={{ p: 1, position: 'sticky', top: 0, zIndex: 'appBar' }}
    >
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2" aria-live="polite" sx={{ fontWeight: 600, mr: 1 }}>
          {t('marketing.planner.selected', { count: picked.size })}
        </Typography>
        <DuncitButton size="small" disabled={shown.length === 0} onClick={() => onPickAll(shown)} data-testid="planner-select-all">
          {t('marketing.planner.selectAll', { count: shown.length })}
        </DuncitButton>
        <DuncitButton size="small" disabled={picked.size === 0} onClick={onClear}>
          {t('marketing.planner.clearSelection')}
        </DuncitButton>
        {button(t('marketing.planner.checkQuality'), <AutoAwesomeIcon />, posts, () => planner.checkQuality(posts))}
        {button(t('marketing.planner.reschedule'), <EventRepeatIcon />, movable, () => planner.reschedule(movable))}
        {button(t('marketing.planner.toDrafts'), <DraftsOutlinedIcon />, waiting, () => planner.toDrafts(waiting))}
        {button(t('marketing.planner.labels'), <LabelOutlinedIcon />, planned, () => planner.label(planned))}
        <DuncitButton
          size="small"
          variant="outlined"
          color="error"
          startIcon={<DeleteOutlineIcon />}
          disabled={posts.length === 0}
          onClick={() => planner.remove(posts)}
          data-testid="planner-bulk-delete"
        >
          {t('shell.common.delete')}
        </DuncitButton>
      </Stack>
    </Paper>
  );
}
