import { useEffect, useMemo } from 'react';

import {
  useBrandingAppearanceStore,
  type BrandingAppearanceData,
} from '@/stores/branding-appearance.store';

export type BrandingAppearance = BrandingAppearanceData['branding'];

/**
 * Admin › Branding's colour-theme defaults and the Home host card picture.
 * Undefined until they arrive, and when the server is older than the fields —
 * then the app keeps the bundled defaults (Violet, dark) and the card shows no
 * picture.
 */
export function useBrandingAppearance(): BrandingAppearance | undefined {
  const data = useBrandingAppearanceStore((s) => s.data);
  const fetch = useBrandingAppearanceStore((s) => s.fetch);

  useEffect(() => {
    fetch();
  }, [fetch]);

  return data?.branding;
}

/**
 * Branding with the colour-theme fields laid over it: what the app root themes
 * from. Undefined until Branding itself has arrived; without the colour-theme
 * request (an older server) it is Branding alone, so nothing else is lost.
 */
export function useAppBranding<B extends object>(branding: B | undefined) {
  const appearance = useBrandingAppearance();
  return useMemo(
    () => (branding ? { ...branding, ...appearance } : undefined),
    [branding, appearance],
  );
}
