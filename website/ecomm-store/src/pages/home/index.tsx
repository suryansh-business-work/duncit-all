import { useQuery } from '@apollo/client/react';
import { Alert, Stack, Typography } from '@mui/material';
import { parseApiError } from '@duncit/utils';

import { PageSkeleton } from '../../components/PageSkeleton';
import { useStoreSettings } from '../../app/providers/StoreSettingsProvider';
import { GreetingRibbon } from '../../components/festive';
import { STORE_HOME } from '../../graphql/catalog';
import { visuallyHidden } from '../../lib/a11y';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { SECTION_GAP } from '../../theme/layout';
import { REVEAL_SECTIONS_SX } from '../../theme/motion';
import { HomeGreeting } from './HomeGreeting';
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

  return (
    <>
      <Typography component="h1" sx={visuallyHidden}>
        {settings.seo_title || settings.store_name}
      </Typography>
      <HomeGreeting />
      <GreetingRibbon />
      <Stack sx={{ gap: SECTION_GAP, ...REVEAL_SECTIONS_SX }}>
        {loading && sections.length === 0 ? <PageSkeleton of="home" /> : null}
        {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
        {sections.map((section) => (
          <Section key={section.id} section={section} />
        ))}
      </Stack>
    </>
  );
}
