import { useEffect } from 'react';

import { useUserInfoSession } from '@/hooks/useUserInfoSession';
import { startProductAnalytics } from '@/services/product-analytics';
import { useAuthStore } from '@/stores/auth.store';
import { useConfigStore } from '@/stores/config.store';
import { useConsentStore } from '@/stores/consent.store';
import { useIntroStore } from '@/stores/intro.store';
import { useSelectedVenueStore } from '@/stores/selected-venue.store';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { useThemeStore } from '@/stores/theme.store';
import { fireAndForget } from '@/utils/fire-and-forget';
import { currentStudio } from '@studio/variant/currentStudio';

/**
 * Everything read once on launch, through the member app's own stores: the
 * theme pick, the tracking choice, the saved session, the Tech portal config
 * and the venue the owner last worked on. The shared header always reads this
 * app's studio (its Studio search, never the member Search), so the mode is
 * set, not restored — and not saved, as a studio app has no other studio.
 * Gig Jobs holds no studio, so it reads as the member app does.
 * Returns whether the saved session, and whether Getting started was seen, have
 * been read — the navigator waits for both, so it opens on the right screen.
 */
export function useStudioAppBoot(): boolean {
  const ready = useAuthStore((s) => s.ready);
  const introRead = useIntroStore((s) => s.seen !== null);
  useUserInfoSession();

  useEffect(() => {
    useStudioModeStore.setState({ mode: currentStudio().mode ?? 'USER', hydrated: true });
    fireAndForget(useThemeStore.getState().hydrate());
    fireAndForget(useConsentStore.getState().hydrate());
    fireAndForget(useIntroStore.getState().hydrate());
    fireAndForget(useSelectedVenueStore.getState().hydrate());
    fireAndForget(useAuthStore.getState().bootstrap());
    fireAndForget(useConfigStore.getState().load());
    return startProductAnalytics();
  }, []);

  return ready && introRead;
}
