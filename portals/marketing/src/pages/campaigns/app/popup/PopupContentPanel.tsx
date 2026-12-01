import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { ContentPanelProps } from '../../registry';
import { popupRows } from '../app-copy';
import ContentPanel from '../parts/ContentPanel';
import ShownFacts from '../parts/ShownFacts';
import { POPUP_CAMPAIGN, type PopupApp, type PopupContent } from '../queries';
import PopupPreview from './PopupPreview';

const contentOf = (app: PopupApp) => app.popup;

/** What a popup shows, on which devices and until when. */
export default function PopupContentPanel({ campaignId }: Readonly<ContentPanelProps>) {
  const { t } = useTranslation();
  return (
    <ContentPanel<PopupApp, PopupContent> campaignId={campaignId} query={POPUP_CAMPAIGN} contentOf={contentOf}>
      {(content, app) => (
        <Stack spacing={2}>
          <ShownFacts title={t('marketing.campaigns.popup.content')} says={popupRows(t, content)} app={app} />
          <PopupPreview content={content} />
        </Stack>
      )}
    </ContentPanel>
  );
}
