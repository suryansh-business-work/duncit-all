import { Avatar, ListItem, ListItemAvatar, ListItemText } from '@mui/material';
import PersonOffOutlinedIcon from '@mui/icons-material/PersonOffOutlined';
import { useDateFormat } from '@duncit/app-settings';
import { podViewerName } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';
import type { PodViewerRow } from './types';

/** One viewer: who, how many times, and when they last looked (admin date format). */
export default function PodViewerItem({ row }: Readonly<{ row: PodViewerRow }>) {
  const { t } = useTranslation();
  const fmt = useDateFormat();
  // One naming rule with the app's Club Admin card (@duncit/utils).
  const name = podViewerName(row, t);
  const when = `${fmt.formatDate(row.last_viewed_at)} ${fmt.formatTime(row.last_viewed_at)}`;
  return (
    <ListItem disableGutters data-testid={`pod-viewer-${row.user_id ?? 'anonymous'}`}>
      <ListItemAvatar>
        <Avatar src={row.photo ?? undefined} alt="">
          {row.anonymous ? <PersonOffOutlinedIcon fontSize="small" /> : name.charAt(0).toUpperCase()}
        </Avatar>
      </ListItemAvatar>
      <ListItemText
        primary={name}
        secondary={`${t('podDetailsPanel.podViewers.viewedTimes', { vars: { count: row.views } })} · ${t('podDetailsPanel.podViewers.lastViewed', { vars: { when } })}`}
      />
    </ListItem>
  );
}
