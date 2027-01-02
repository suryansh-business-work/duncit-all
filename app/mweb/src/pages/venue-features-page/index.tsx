import { Stack } from '@mui/material';
import { logs } from '@duncit/logs';
import { VenueFeatures } from '@duncit/venue-smart/features';
import StudioPageHeader from '../../components/StudioPageHeader';
import { useFeatureFlag, usePublicFeatureFlags } from '../../hooks/useFeatureFlag';
import { useUserInfo } from '../../user-info/useUserInfo';
import { useTranslation } from '../../i18n/useTranslation';
import { RISE_CHILDREN_SX } from '../../components/motion/riseChildren';

const NO_ROLES: string[] = [];

/**
 * /venues/features: which pages the owner's Venue Studio menu shows, on every
 * app — the Partners console's page on mWeb (@duncit/venue-smart/features).
 */
export default function VenueFeaturesPage() {
  const { t } = useTranslation();
  const { me } = useUserInfo();
  const autoPods = useFeatureFlag('auto_pods');
  const appFlags = usePublicFeatureFlags();
  return (
    <Stack spacing={2} sx={{ maxWidth: 760, mx: 'auto', width: '100%', ...RISE_CHILDREN_SX }} data-testid="venue-features-page">
      <StudioPageHeader title={t('mweb.studioOptions.venueFeatures')} info={t('studioMenu.info.venueFeatures')} />
      <VenueFeatures
        appearance="member"
        roles={me?.roles ?? NO_ROLES}
        autoPods={autoPods}
        appFlags={appFlags}
        onError={(error) => logs.mWeb.warn('VenueFeaturesPage', 'features', { error })}
      />
    </Stack>
  );
}
