import { useEffect } from 'react';
import { useQuery } from '@apollo/client/react';
import { Stack, Typography } from '@mui/material';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { STORE_PAGE_SECTIONS } from '../../graphql/catalog';
import { logFailure } from '../../lib/log';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { SECTION_GAP } from '../../theme/layout';
import { Section } from '../home/sections';
import { OnboardingMeetingSection } from '../home/sections/OnboardingMeetingSection';
import { PageBody } from './StorePageView';

/** /pages/about: the store's own words, the bands the operator arranged, then the ways to work with Duncit. */
export function AboutPage() {
  const { t } = useStoreT();
  const settings = useStoreSettings();
  const title = t('ecommStore.pages.about');
  usePageSeo(title);
  const { data, error } = useQuery(STORE_PAGE_SECTIONS, { variables: { page: 'ABOUT' } });
  useEffect(() => {
    if (error) logFailure('about', 'storePageSections')(error);
  }, [error]);
  return (
    <Stack sx={{ gap: SECTION_GAP }}>
      <Stack spacing={2} sx={{ maxWidth: 820, width: '100%', mx: 'auto' }} data-testid="policy-page">
        <Typography variant="h1">{title}</Typography>
        <PageBody html={settings.about_html} />
      </Stack>
      {(data?.storePageSections ?? []).map((section) => (
        <Section key={section.id} section={section} />
      ))}
      <OnboardingMeetingSection />
    </Stack>
  );
}
