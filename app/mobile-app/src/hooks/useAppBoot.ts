import { useEffect } from 'react';

import { useAppVersionStore } from '@/stores/app-version.store';
import { useAuthStore } from '@/stores/auth.store';
import { useCartStore } from '@/stores/cart.store';
import { useConfigStore } from '@/stores/config.store';
import { useConsentStore } from '@/stores/consent.store';
import { useIntroStore } from '@/stores/intro.store';
import { useStudioModeStore } from '@/stores/studio-mode.store';
import { useThemeStore } from '@/stores/theme.store';

/**
 * What the member app reads as it launches. True once the persisted token and
 * the intro flag have been read, so the navigation gate starts on the right
 * group.
 */
export function useAppBoot(): boolean {
  const hydrateTheme = useThemeStore((s) => s.hydrate);
  const hydrateStudioMode = useStudioModeStore((s) => s.hydrate);
  const hydrateCart = useCartStore((s) => s.hydrate);
  const hydrateConsent = useConsentStore((s) => s.hydrate);
  const hydrateIntro = useIntroStore((s) => s.hydrate);
  const introRead = useIntroStore((s) => s.seen !== null);
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const ready = useAuthStore((s) => s.ready);
  const loadConfig = useConfigStore((s) => s.load);
  const loadAppVersion = useAppVersionStore((s) => s.fetch);

  useEffect(() => {
    hydrateTheme();
    hydrateStudioMode();
    hydrateCart().catch(() => undefined);
    // The tracking choice: until it is read, nothing optional runs and the
    // consent sheet stays closed.
    hydrateConsent().catch(() => undefined);
    hydrateIntro().catch(() => undefined);
    bootstrap();
    // Pull Google/Maps config from the server (Tech portal source); best-effort,
    // the env fallback applies until it resolves.
    loadConfig();
    // Fetch the latest published app version for the force-update gate (public,
    // best-effort — a failure leaves the gate open, never locking users out).
    loadAppVersion();
  }, [
    hydrateTheme,
    hydrateStudioMode,
    hydrateCart,
    hydrateConsent,
    hydrateIntro,
    bootstrap,
    loadConfig,
    loadAppVersion,
  ]);

  return ready && introRead;
}
