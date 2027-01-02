import { Text, XStack, YStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

export interface StripStat {
  testID: string;
  label: string;
  value: string;
}

/** A Club Admin row's figures in one tinted box: each value over its muted
 * name, side by side. mWeb twin: components/club-admin/StatStrip. */
export function StatStrip({ stats }: Readonly<{ stats: readonly StripStat[] }>) {
  return (
    <XStack
      gap={spacing.sm}
      paddingHorizontal={spacing.sm}
      paddingVertical={spacing.md}
      borderRadius={radii.lg}
      backgroundColor="$soft"
    >
      {stats.map((stat) => (
        <YStack key={stat.testID} testID={stat.testID} flex={1} alignItems="center" gap={2}>
          <Text fontSize={14} fontWeight="700" color="$color" numberOfLines={1}>
            {stat.value}
          </Text>
          <Text fontSize={11} fontWeight="600" color="$muted" numberOfLines={1}>
            {stat.label}
          </Text>
        </YStack>
      ))}
    </XStack>
  );
}
