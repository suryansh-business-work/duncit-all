import { MenuItem, Stack, TextField } from '@mui/material';
import { LEARNING_VIDEO_STATUSES } from '@duncit/forms/schemas';
import { useTranslation } from '@duncit/shell';
import { portalMenuItems } from './portalMenuItems';
import type { LearningVideoStatus } from './types';

export interface UploadsFilterValues {
  /** A console key; null is every console. */
  portal: string | null;
  /** null is every status. */
  status: LearningVideoStatus | null;
}

interface Props extends UploadsFilterValues {
  onPortal: (portal: string | null) => void;
  onStatus: (status: LearningVideoStatus | null) => void;
}

const statusOf = (value: string): LearningVideoStatus | null => (value === 'DRAFT' || value === 'PUBLISHED' ? value : null);

/** The two arguments `learningVideosTable` takes beside the table's own search and paging: the console and the status. */
export default function UploadsFilters({ portal, status, onPortal, onStatus }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
      <TextField
        select
        size="small"
        label={t('learning.uploads.portalFilter')}
        slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
        value={portal ?? ''}
        onChange={(event) => onPortal(event.target.value || null)}
        sx={{ minWidth: (theme) => theme.spacing(24) }}
      >
        <MenuItem value="">{t('learning.uploads.allPortals')}</MenuItem>
        {portalMenuItems(t)}
      </TextField>
      <TextField
        select
        size="small"
        label={t('learning.uploads.statusFilter')}
        slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}
        value={status ?? ''}
        onChange={(event) => onStatus(statusOf(event.target.value))}
        sx={{ minWidth: (theme) => theme.spacing(24) }}
      >
        <MenuItem value="">{t('learning.uploads.allStatuses')}</MenuItem>
        {LEARNING_VIDEO_STATUSES.map((value) => (
          <MenuItem key={value} value={value}>
            {t(value === 'PUBLISHED' ? 'learning.uploads.statusPublished' : 'learning.uploads.statusDraft')}
          </MenuItem>
        ))}
      </TextField>
    </Stack>
  );
}
