import { useTheme } from '@mui/material';
import { LOYALTY_TEASER_COLORS, type LoyaltyTeaserFace } from '@duncit/utils';

/** The face's colour for the active mode, and the ground of its tile. */
export function useFaceColors(face: LoyaltyTeaserFace) {
  const theme = useTheme();
  const colors = LOYALTY_TEASER_COLORS[face];
  return { ink: colors[theme.palette.mode], tint: colors.tint };
}
