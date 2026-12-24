import { Link as RouterLink } from 'react-router';
import { List, ListItemButton, ListItemIcon, ListItemText, Typography } from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { useTranslation } from '@duncit/shell';
import { SectionCard } from '@duncit/ui';
import { formatClock } from '../../lib/format';
import { playlistSlug, watchPath } from '../../lib/learning';
import type { LearningContinueItem } from '../../lib/types';

/** The last videos finished, each with its check mark, newest first. */
export default function RecentlyCompleted({ items }: Readonly<{ items: readonly LearningContinueItem[] }>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('learning.recent.title')} subtitle={t('learning.recent.subtitle')}>
      {items.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {t('learning.recent.empty')}
        </Typography>
      ) : (
        <List dense disablePadding aria-label={t('learning.recent.title')}>
          {items.map((item) => (
            <ListItemButton
              key={item.tutorial_id}
              component={RouterLink}
              to={watchPath(item.tutorial_id, { list: item.playlist ? playlistSlug(item.playlist) : null, portal: item.portal })}
            >
              <ListItemIcon sx={{ minWidth: (theme) => theme.spacing(4) }}>
                <CheckCircleIcon fontSize="small" color="success" titleAccess={t('learning.video.completed')} />
              </ListItemIcon>
              <ListItemText primary={item.title} secondary={[item.playlist, formatClock(item.duration_sec)].filter(Boolean).join(' · ')} />
            </ListItemButton>
          ))}
        </List>
      )}
    </SectionCard>
  );
}
