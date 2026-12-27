import { useQuery } from '@apollo/client/react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import EventBusyRoundedIcon from '@mui/icons-material/EventBusyRounded';
import { DuncitButton } from '@duncit/buttons';
import { onboardingBookingHref } from '@duncit/brand/onboarding-meeting';
import { Loader } from '@duncit/ui';
import { parseApiError } from '@duncit/utils';

import { EmptyState } from '../../components/EmptyState';
import { PetPodRow } from '../../components/PetPodRow';
import { earnwithUrl } from '../../config/env';
import { STORE_PET_PODS } from '../../graphql/pods';
import { usePageSeo } from '../../lib/usePageSeo';
import { useStoreT } from '../../i18n';
import { STORE_TOKENS as T } from '../../theme/tokens';
import { ShelfHeading } from '../shelf/ShelfHeading';

/** The most the server lists at once. */
const PAGE_LIMIT = 24;

/** "Want to host one?": the way to a call with the hosts team. */
function HostBand() {
  const { t } = useStoreT();
  return (
    <Stack
      component="section"
      direction={{ xs: 'column', md: 'row' }}
      sx={{ bgcolor: T.brandTint, borderRadius: `${T.radius.card}px`, px: { xs: '20px', md: '40px' }, py: { xs: '28px', md: '40px' }, gap: { xs: '20px', md: '32px' }, alignItems: { xs: 'flex-start', md: 'center' }, justifyContent: 'space-between' }}
    >
      <Box>
        <Typography variant="h2" sx={{ fontSize: { xs: '2.125rem', md: '2.125rem' } }}>
          {t('ecommStore.pods.hostTitle')}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: '10px' }}>
          {t('ecommStore.pods.hostText')}
        </Typography>
      </Box>
      <DuncitButton href={onboardingBookingHref('host', earnwithUrl())} target="_blank" rel="noopener noreferrer" variant="contained" size="large" sx={{ flexShrink: 0 }}>
        {t('ecommStore.pods.hostCta')}
      </DuncitButton>
    </Stack>
  );
}

/** /pet-pods: every upcoming pet pod, soonest first (or the latest past ones while none is coming up), and an invitation to host one. */
export function PetPodsPage() {
  const { t } = useStoreT();
  usePageSeo(t('ecommStore.pods.title'), t('ecommStore.pods.pageIntro'));
  const { data, loading, error } = useQuery(STORE_PET_PODS, { variables: { limit: PAGE_LIMIT } });
  const pods = data?.storePetPods;
  return (
    <Stack sx={{ gap: { xs: '28px', md: '36px' } }}>
      <ShelfHeading title={t('ecommStore.pods.title')} description={t('ecommStore.pods.pageIntro')} />
      {loading && !pods ? <Loader label={t('ecommStore.common.loading')} /> : null}
      {error ? <Alert severity="error">{parseApiError(error, t('ecommStore.common.loadFailed'))}</Alert> : null}
      {pods?.length === 0 ? <EmptyState icon={<EventBusyRoundedIcon />} title={t('ecommStore.pods.emptyTitle')} body={t('ecommStore.pods.emptyBody')} /> : null}
      {pods?.[0]?.ended ? <Alert severity="info">{t('ecommStore.pods.pastNote')}</Alert> : null}
      {pods && pods.length > 0 ? (
        <div>
          {pods.map((pod) => (
            <PetPodRow key={pod.id} pod={pod} full />
          ))}
        </div>
      ) : null}
      <HostBand />
    </Stack>
  );
}
