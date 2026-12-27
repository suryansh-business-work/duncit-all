import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';

import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { GreetingRibbon } from '../../components/festive';
import { STORE_HOME } from '../../graphql/catalog';
import { visuallyHidden } from '../../lib/a11y';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { SECTION_GAP } from '../../theme/layout';
import { HomeGreeting } from './HomeGreeting';
import { OnboardingMeetingSection } from './sections/OnboardingMeetingSection';
import { Section } from './sections';

/**
 * The home page: the operator's sections in their order (the free-delivery
 * strip is one of them, wherever it was placed), with the occasion's greeting
 * over the first.
 */
export function HomePage() {
  const { t } = useStoreT();
  const settings = useStoreSettings();
  usePageSeo(settings.seo_title || settings.store_name, settings.seo_description);
  const { data, loading, error } = useQuery(STORE_HOME);
  const sections = data?.storeHome ?? [];
  // Pet pods placed last close the page, under the role cards every Duncit home page ends with.
  const closing = sections.at(-1)?.kind === 'PET_PODS' ? sections.slice(-1) : [];

  return (
    <>
      <Typography component="h1" sx={visuallyHidden}>
        {settings.seo_title || settings.store_name}
      </Typography>
      <HomeGreeting />
      <GreetingRibbon />
      <Stack sx={{ gap: SECTION_GAP }}>
        {loading && sections.length === 0 ? <Loader label={t('ecommStore.common.loading')} /> : null}
        {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
        {sections.slice(0, sections.length - closing.length).map((section) => (
          <Section key={section.id} section={section} />
        ))}
        {/* Every Duncit website ends its home page with the onboarding-meeting role cards. */}
        <OnboardingMeetingSection />
        {closing.map((section) => (
          <Section key={section.id} section={section} />
        ))}
      </Stack>
    </>
  );
}
