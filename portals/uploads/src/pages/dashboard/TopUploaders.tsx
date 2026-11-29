import { List, ListItem, ListItemText, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { formatBytes } from '@duncit/utils';
import { formatCount } from '../../lib/format';
import type { DashboardUploader } from './queries';

/** Who uploaded the most in the window, by file count, with how much space it took. */
export default function TopUploaders({ uploaders }: Readonly<{ uploaders: readonly DashboardUploader[] }>) {
  const { t, locale } = useTranslation();
  const title = t('uploads.dashboard.topUploaders');
  return (
    <SectionCard title={title}>
      {uploaders.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="uploads-top-uploaders-empty">
          {t('uploads.dashboard.chartEmpty')}
        </Typography>
      ) : (
        <List dense disablePadding aria-label={title} data-testid="uploads-top-uploaders">
          {uploaders.map((entry, index) => (
            <ListItem key={entry.user.id} divider={index < uploaders.length - 1} disableGutters>
              <ListItemText
                primary={entry.user.name || t('uploads.common.unknown')}
                secondary={t('uploads.dashboard.uploaderValue', {
                  vars: { files: formatCount(entry.files, locale), size: formatBytes(entry.bytes) },
                })}
              />
            </ListItem>
          ))}
        </List>
      )}
    </SectionCard>
  );
}
