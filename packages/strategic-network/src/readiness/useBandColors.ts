import { useTheme } from '@mui/material/styles';
import type { NearbyBand } from '@duncit/utils';

/** Short supply is the theme's red, partly ready its yellow, ready its green. */
export function useBandColors(): Readonly<Record<NearbyBand, string>> {
  const { palette } = useTheme();
  return { LOW: palette.error.main, MEDIUM: palette.warning.main, HIGH: palette.success.main };
}
