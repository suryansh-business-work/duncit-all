import { Text } from 'tamagui';

import { RollingNumber } from '@/animations/RollingNumber';
import { SurfaceCard } from '@/components/SurfaceCard';

/** A longer figure keeps the shrink-to-fit text, which the rolling digits cannot do. */
const ROLL_LIMIT = 12;

interface Props {
  label: string;
  value: string | number;
  /** `lg` for a short count, `md` for money that must not be cut off. */
  size?: 'md' | 'lg';
  /** The line under the figure saying what it counts. */
  hint?: string;
  testID?: string;
}

/** Stat tile shared by the studio dashboards: a muted label over the figure, on
 * a surface card. mWeb twin: pages/host-dashboard-page/StatCard. */
export function StatTile({
  label,
  value,
  size = 'md',
  hint,
  testID = 'stat-tile',
}: Readonly<Props>) {
  const figure = String(value);
  const fontSize = size === 'lg' ? 24 : 20;
  return (
    <SurfaceCard testID={testID} flex={1} gap={4}>
      <Text
        testID={`${testID}-label`}
        fontSize={12}
        fontWeight="600"
        color="$muted"
        numberOfLines={1}
      >
        {label}
      </Text>
      {figure.length <= ROLL_LIMIT ? (
        <RollingNumber
          testID={`${testID}-value`}
          value={figure}
          fontSize={fontSize}
          lineHeight={fontSize + 6}
          fontWeight="700"
          color="$color"
        />
      ) : (
        <Text
          testID={`${testID}-value`}
          fontSize={fontSize}
          fontWeight="700"
          color="$color"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
        >
          {value}
        </Text>
      )}
      {hint ? (
        <Text testID={`${testID}-hint`} fontSize={12} color="$muted">
          {hint}
        </Text>
      ) : null}
    </SurfaceCard>
  );
}
