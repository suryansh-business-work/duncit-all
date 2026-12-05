import { Text, XStack, YStack } from 'tamagui';

import { RADII } from '@/constants/design';
import type { StatRow } from '@/features/leads-dashboard/dashboardTables';

/**
 * The portal's lead-type and owner tables on a phone: one card per row, its
 * name and then each column's figure under the column's name.
 */
export function StatList({
  rows,
  empty,
  testID,
}: Readonly<{ rows: readonly StatRow[]; empty: string; testID: string }>) {
  if (rows.length === 0) {
    return (
      <Text color="$muted" paddingVertical="$3" textAlign="center" testID={`${testID}-empty`}>
        {empty}
      </Text>
    );
  }
  return (
    <YStack gap="$2" testID={testID}>
      {rows.map((row) => (
        <YStack
          key={row.key}
          gap="$1.5"
          padding="$3"
          borderRadius={RADII.md}
          borderWidth={1}
          borderColor="$borderColor"
          accessible
          aria-label={[row.label, ...row.stats.map((stat) => `${stat.label}: ${stat.value}`)].join(
            '. ',
          )}
          testID={`${testID}-${row.key}`}
        >
          <Text fontWeight="700">{row.label}</Text>
          <XStack flexWrap="wrap" gap="$3">
            {row.stats.map((stat) => (
              <YStack key={stat.key} minWidth={64}>
                <Text color="$muted" fontSize="$1">
                  {stat.label}
                </Text>
                <Text fontWeight="700">{stat.value}</Text>
              </YStack>
            ))}
          </XStack>
        </YStack>
      ))}
    </YStack>
  );
}
