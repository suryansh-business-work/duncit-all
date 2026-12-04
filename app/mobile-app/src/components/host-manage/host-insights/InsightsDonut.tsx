import { View } from 'react-native';
import { PieChart } from 'react-native-gifted-charts';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { statusShares, type StatusSlice } from '@duncit/utils';

const RADIUS = 72;
const INNER_RADIUS = 48;
const DOT_SIZE = 10;

/** The total in the donut hole, with its caption under it. */
function DonutCentre({ total, caption }: Readonly<{ total: number; caption: string }>) {
  return (
    <YStack alignItems="center">
      <Text testID="insights-donut-total" fontSize={22} fontWeight="700" color="$color">
        {total}
      </Text>
      <Text fontSize={10} color="$muted">
        {caption}
      </Text>
    </YStack>
  );
}

/** gifted-charts takes the centre as a render function; built outside the
 * donut so each render does not mint a new component type. */
const donutCentre = (total: number, caption: string) =>
  function Centre() {
    return <DonutCentre total={total} caption={caption} />;
  };

/** Pod-status donut with the total in the middle and a legend that gives each
 * state its count and share. RN twin of mWeb's `StatusDonut`. */
export function InsightsDonut({ slices }: Readonly<{ slices: StatusSlice[] }>) {
  const { t } = useTranslation();
  const { surface } = useThemeColors();
  const { total, shares } = statusShares(slices);
  return (
    <XStack testID="insights-donut-chart" alignItems="center" gap={16}>
      <View>
        <PieChart
          donut
          radius={RADIUS}
          innerRadius={INNER_RADIUS}
          innerCircleColor={surface}
          data={shares.map((s) => ({ value: s.value, color: s.color }))}
          centerLabelComponent={donutCentre(total, t('mweb.hostDashboard.insights.donutTotal'))}
        />
      </View>
      <YStack flex={1} gap={8} role="list">
        {shares.map((s) => (
          <XStack
            key={s.label}
            testID="insights-legend-row"
            role="listitem"
            alignItems="center"
            gap={8}
          >
            <YStack
              width={DOT_SIZE}
              height={DOT_SIZE}
              borderRadius={999}
              backgroundColor={s.color}
            />
            <Text flex={1} fontSize={13} color="$color" numberOfLines={1}>
              {s.label}
            </Text>
            <Text fontSize={13} fontWeight="600" color="$color">
              {t('mweb.hostDashboard.insights.legendValue', {
                vars: { count: s.value, percent: s.percent },
              })}
            </Text>
          </XStack>
        ))}
      </YStack>
    </XStack>
  );
}
