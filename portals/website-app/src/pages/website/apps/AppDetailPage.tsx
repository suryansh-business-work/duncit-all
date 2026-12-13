import { Link as RouterLink, useParams } from 'react-router';
import { Stack } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { DuncitButton } from '@duncit/buttons';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { useTutorialAppOptions } from '@duncit/tutorial-form';
import { PageHeader } from '@duncit/ui';
import CaptionsTab from './captions/CaptionsTab';
import AppDetailsTab from './details/AppDetailsTab';
import LearningVideosTab from './videos/LearningVideosTab';

type AppTab = 'details' | 'videos' | 'captions';

const ID_PREFIX = 'website-app-page';

/** One app on duncit.com/apps: its page, its Learning videos and the subtitles of each video. */
export default function AppDetailPage() {
  const { t } = useTranslation();
  const { appId = '' } = useParams();
  const { labelOf } = useTutorialAppOptions();
  const tabs = useTabParam<AppTab>({
    items: [
      { value: 'details', label: t('websiteApp.apps.tabDetails') },
      { value: 'videos', label: t('websiteApp.apps.tabVideos') },
      { value: 'captions', label: t('websiteApp.apps.tabCaptions') },
    ],
    fallback: 'details',
  });
  const name = labelOf(appId);

  return (
    <Stack spacing={2}>
      <PageHeader
        title={name}
        subtitle={t('websiteApp.apps.subtitle')}
        titleWeight={700}
        actions={
          <DuncitButton component={RouterLink} to="/apps" variant="outlined" startIcon={<ArrowBackIcon />}>
            {t('websiteApp.apps.back')}
          </DuncitButton>
        }
      />
      <DuncitTabs {...tabs} idPrefix={ID_PREFIX} aria-label={name} />
      <div {...tabPanelProps(ID_PREFIX, tabs.value)}>
        {tabs.value === 'details' && <AppDetailsTab appId={appId} />}
        {tabs.value === 'videos' && <LearningVideosTab appId={appId} />}
        {tabs.value === 'captions' && <CaptionsTab appId={appId} />}
      </div>
    </Stack>
  );
}
