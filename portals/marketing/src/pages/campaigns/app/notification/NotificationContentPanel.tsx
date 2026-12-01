import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ContentPanelProps } from '../../registry';
import { notificationRows } from '../app-copy';
import ContentPanel from '../parts/ContentPanel';
import DeviceList from '../parts/DeviceList';
import Facts from '../parts/Facts';
import { NOTIFICATION_CAMPAIGN, type NotificationApp, type NotificationContent } from '../queries';
import NotificationPreview from './NotificationPreview';

const contentOf = (app: NotificationApp) => app.notification;

/** What a notification said, and on which devices. */
export default function NotificationContentPanel({ campaignId }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  return (
    <ContentPanel<NotificationApp, NotificationContent> campaignId={campaignId} query={NOTIFICATION_CAMPAIGN} contentOf={contentOf}>
      {(content, { devices, ignore_quiet }) => {
        const quiet = ignore_quiet ? [{ label: t('marketing.campaigns.settings.quiet'), value: t('marketing.campaigns.schedule.ignoreQuiet') }] : [];
        return (
          <Stack spacing={2}>
            <Facts
              title={t('marketing.campaigns.notification.content')}
              rows={[...notificationRows(t, content), { label: t('marketing.campaigns.device.label'), value: <DeviceList devices={devices} /> }, ...quiet]}
            />
            <NotificationPreview content={content} devices={devices} />
          </Stack>
        );
      }}
    </ContentPanel>
  );
}
