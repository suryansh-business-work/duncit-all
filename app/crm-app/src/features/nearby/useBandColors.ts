import { useTheme } from 'tamagui';
import type { NearbyBand } from '@duncit/utils';

/** Short supply is the theme's red, partly ready its yellow, ready its green, as on the portals. */
export function useBandColors(): Readonly<Record<NearbyBand, string>> {
  const theme = useTheme();
  return { LOW: theme.danger?.val, MEDIUM: theme.warning?.val, HIGH: theme.success?.val };
}
