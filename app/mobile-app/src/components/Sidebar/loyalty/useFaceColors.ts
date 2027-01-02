import { LOYALTY_TEASER_COLORS, type LoyaltyTeaserFace } from '@duncit/utils';

import { useThemeStore } from '@/stores/theme.store';

/** The face's colour for the active scheme, and the ground of its tile. */
export function useFaceColors(face: LoyaltyTeaserFace) {
  const scheme = useThemeStore((s) => s.scheme);
  const colors = LOYALTY_TEASER_COLORS[face];
  return { ink: colors[scheme], tint: colors.tint };
}
