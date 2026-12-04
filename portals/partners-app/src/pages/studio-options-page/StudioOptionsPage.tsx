import { useMemo } from 'react';
import { Stack } from '@mui/material';
import { useFeatureFlag } from '@duncit/app-settings';
import { useTranslation } from '@duncit/shell';
import { useUserData } from '@duncit/user-context';
import {
  STUDIO_OPTIONS_ENTRY,
  STUDIO_SHARED_SECTIONS,
  studioMenuSections,
  studioOptionsFor,
  type PartnerStudioMode,
} from '@duncit/utils';
import StudioPageHeader from '../../components/studio/StudioPageHeader';
import { useStudioFlags } from '../../components/studio/useStudioFlags';
import { AUTO_PODS_OPTION_KEY, useAutoPodsWaiting } from '../../components/studio/useAutoPodsWaiting';
import { REQUESTS_OPTION_KEY, useVenueRequestsWaiting } from '../../components/studio/useVenueRequestsWaiting';
import StudioOptionSection from './StudioOptionSection';
import VenueOptionsPicker from './VenueOptionsPicker';

interface Props {
  mode: PartnerStudioMode;
}

/**
 * A studio's All options page: every option the shared catalogue (@duncit/utils
 * studio-options) lists for the studio, under the same groups and in the same
 * order as the sidebar and the apps' Studio, then Help, Gig Jobs and Earn.
 */
export default function StudioOptionsPage({ mode }: Readonly<Props>) {
  const { t } = useTranslation();
  const { user } = useUserData();
  const autoPods = useFeatureFlag('auto_pods');
  const entry = STUDIO_OPTIONS_ENTRY[mode];
  const flags = useStudioFlags();
  const roles = user?.roles;
  const sections = useMemo(
    () => studioMenuSections(mode, studioOptionsFor(mode, roles ?? [], { autoPods, flags })),
    [mode, roles, autoPods, flags],
  );
  // The counts the sidebar already fetched — read from the same cache.
  const requestsWaiting = useVenueRequestsWaiting(mode === 'VENUE', 'cache');
  const autoPodsWaiting = useAutoPodsWaiting(mode, autoPods);
  const badges = { [REQUESTS_OPTION_KEY]: requestsWaiting, [AUTO_PODS_OPTION_KEY]: autoPodsWaiting };

  return (
    <Stack spacing={3} sx={{ width: '100%', maxWidth: 760 }} data-testid={`studio-options-${mode}`}>
      <StudioPageHeader title={t(entry.labelKey)} hint={t(entry.hintKey)} />
      {mode === 'VENUE' && <VenueOptionsPicker />}
      {sections.map((section) => (
        <StudioOptionSection key={section.key} section={section} badges={badges} />
      ))}
      {/* Help, Gig Jobs and Earn end every studio — not a page for a studio the user does not hold. */}
      {sections.length > 0 &&
        STUDIO_SHARED_SECTIONS.map((section) => <StudioOptionSection key={section.key} section={section} />)}
    </Stack>
  );
}
