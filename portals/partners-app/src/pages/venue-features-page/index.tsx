import { Stack } from '@mui/material';
import { useFeatureFlag } from '@duncit/app-settings';
import { logs } from '@duncit/logs';
import { useTranslation } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import { VenueFeatures } from '@duncit/venue-smart/features';
import StudioPageHeader from '../../components/studio/StudioPageHeader';
import { useServerStudioFlags } from '../../components/studio/useStudioFlags';

const NO_ROLES: string[] = [];

/** /venues/features: which pages the owner's Venue Studio menu shows, on every app (@duncit/venue-smart/features). */
export default function VenueFeaturesPage() {
  const { t } = useTranslation();
  const { user } = useUserData();
  const autoPods = useFeatureFlag('auto_pods');
  const flags = useServerStudioFlags();
  return (
    <Stack spacing={2} sx={{ width: '100%', maxWidth: 760 }}>
      <StudioPageHeader title={t('mweb.studioOptions.venueFeatures')} hint={t('mweb.studioOptions.venueFeaturesHint')} />
      <VenueFeatures
        roles={user?.roles ?? NO_ROLES}
        autoPods={autoPods}
        flags={flags}
        onError={(error) => logs.portal['partners-app'].warn('VenueFeaturesPage', 'features', { error })}
      />
    </Stack>
  );
}
