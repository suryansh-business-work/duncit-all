import { List, ListItem, ListItemText, Typography } from '@mui/material';
import { formatDateTime } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import type { AppUpdateNotice } from './queries';

/** A notice still on its way (SENDING) reads as sending. */
const STATUS_KEY: Record<string, string> = {
  SENT: 'techMobile.noticeSent',
  FAILED: 'techMobile.noticeFailed',
};

/** The last update notices sent for this platform, so nobody sends the same one twice by mistake. */
export default function RecentNotices({ notices }: Readonly<{ notices: AppUpdateNotice[] }>) {
  const { t } = useTranslation();
  if (notices.length === 0) return null;
  return (
    <div>
      <Typography variant="subtitle2" component="h4">
        {t('techMobile.recentNotices')}
      </Typography>
      <List dense disablePadding>
        {notices.map((notice) => (
          <ListItem key={notice.id} disableGutters>
            <ListItemText
              primary={t('techMobile.noticeLine', {
                vars: {
                  version: notice.live_version,
                  users: String(notice.users),
                  delivered: String(notice.delivered),
                  status: t(STATUS_KEY[notice.status] ?? 'techMobile.noticeSending'),
                },
              })}
              secondary={[formatDateTime(notice.created_at), notice.sent_by, notice.error].filter(Boolean).join(' · ')}
            />
          </ListItem>
        ))}
      </List>
    </div>
  );
}
