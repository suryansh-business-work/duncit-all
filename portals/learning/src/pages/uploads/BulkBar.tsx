import { Stack, Typography } from '@mui/material';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import type { LearningVideoStatus } from './types';

interface Props {
  count: number;
  onChange: (status: LearningVideoStatus) => void;
}

/** What the ticked rows can do together. Ticks cover the page on screen only, and the bar says so. */
export default function BulkBar({ count, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={1.5}
      sx={{ alignItems: { sm: 'center' }, p: 1.5, borderRadius: 1, border: 1, borderColor: 'divider', bgcolor: 'action.hover' }}
    >
      <Stack sx={{ flex: 1 }} role="status">
        <Typography variant="subtitle2">{t('learning.uploads.selectedCount', { vars: { count } })}</Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {t('learning.uploads.selectHint')}
        </Typography>
      </Stack>
      <DuncitButton variant="outlined" size="small" onClick={() => onChange('PUBLISHED')}>
        {t('learning.uploads.bulkPublish')}
      </DuncitButton>
      <DuncitButton variant="outlined" size="small" onClick={() => onChange('DRAFT')}>
        {t('learning.uploads.bulkUnpublish')}
      </DuncitButton>
    </Stack>
  );
}
