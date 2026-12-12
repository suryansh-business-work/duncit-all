import { Stack } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { DuncitTabs, tabPanelProps, useTabParam } from '@duncit/tabs';
import { PageHeader } from '@duncit/ui';
import CareerSettingsTab from './career-settings/CareerSettingsTab';
import JobPostsTab from './job-posts/JobPostsTab';

type CareersTab = 'jobs' | 'settings';

const ID_PREFIX = 'website-careers';

/** Job posts on duncit.com/careers, and the HR settings they follow. */
export default function CareersPage() {
  const { t } = useTranslation();
  const tabs = useTabParam<CareersTab>({
    items: [
      { value: 'jobs', label: t('websiteApp.careers.tabPosts') },
      { value: 'settings', label: t('websiteApp.careers.tabSettings') },
    ],
    fallback: 'jobs',
  });

  return (
    <Stack spacing={2}>
      <PageHeader title={t('websiteApp.careers.title')} subtitle={t('websiteApp.careers.subtitle')} titleWeight={700} />
      <DuncitTabs {...tabs} idPrefix={ID_PREFIX} aria-label={t('websiteApp.careers.title')} />
      <div {...tabPanelProps(ID_PREFIX, tabs.value)}>{tabs.value === 'settings' ? <CareerSettingsTab /> : <JobPostsTab />}</div>
    </Stack>
  );
}
