import { Text } from 'tamagui';

import { SurfaceCard } from '@/components/SurfaceCard';

/** What a tile shows while its figure is still on its way. */
export const PENDING_VALUE = '–';

interface Props {
  label: string;
  value: string | number;
  /** One short line on what the figure counts. */
  hint: string;
  testID: string;
}

/** One figure on a studio dashboard: its name, the number, and a line saying what it counts. */
export function InsightTile({ label, value, hint, testID }: Readonly<Props>) {
  return (
    <SurfaceCard testID={testID} flex={1} gap={4}>
      <Text fontSize={13} fontWeight="600" color="$muted" numberOfLines={1}>
        {label}
      </Text>
      <Text
        testID={`${testID}-value`}
        fontSize={22}
        fontWeight="700"
        color="$color"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {value}
      </Text>
      <Text fontSize={12} color="$muted" numberOfLines={2}>
        {hint}
      </Text>
    </SurfaceCard>
  );
}
