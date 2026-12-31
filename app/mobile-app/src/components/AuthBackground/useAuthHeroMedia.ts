import { useMemo } from 'react';

import { useBranding } from '@/hooks/useBranding';
import { authHeroMediaOf, type AuthHeroMedia } from './types';

/**
 * The Duncit app's login image and video (Admin > Login Pages, kept on
 * Branding), by the rule mWeb applies too. A studio app answers this module with
 * its own (its metro.config.js OVERRIDES), so import it by its `@/` name.
 */
export function useAuthHeroMedia(): AuthHeroMedia {
  const { data } = useBranding();
  const branding = data?.branding;
  return useMemo(() => authHeroMediaOf(branding), [branding]);
}
