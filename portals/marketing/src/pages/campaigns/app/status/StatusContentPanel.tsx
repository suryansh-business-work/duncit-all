import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ContentPanelProps } from '../../registry';
import { statusRows } from '../app-copy';
import ContentPanel from '../parts/ContentPanel';
import ShownFacts from '../parts/ShownFacts';
import { STATUS_CAMPAIGN, type StatusApp, type StatusContent } from '../queries';
import StatusPreview from './StatusPreview';

const contentOf = (app: StatusApp) => app.status;

/** What a status shows, on which devices and until when. */
export default function StatusContentPanel({ campaignId }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  return (
    <ContentPanel<StatusApp, StatusContent> campaignId={campaignId} query={STATUS_CAMPAIGN} contentOf={contentOf}>
      {(content, app) => (
        <Stack spacing={2}>
          <ShownFacts title={t('marketing.campaigns.status.content')} says={statusRows(t, content)} app={app} />
          <StatusPreview content={content} />
        </Stack>
      )}
    </ContentPanel>
  );
}
