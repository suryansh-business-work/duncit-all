import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

export interface InfoRowProps {
  icon: keyof typeof MaterialIcons.glyphMap;
  label: string;
  value: string;
  /** Lands on the value node so assertions read the value alone — the row also
   * holds the label and an icon glyph, which would pollute its text content. */
  testID?: string;
}

/** "icon · label / value" line used by every card on the waiting screen. */
export function InfoRow({ icon, label, value, testID }: Readonly<InfoRowProps>) {
  const { muted } = useThemeColors();
  return (
    <XStack gap={12} alignItems="center" paddingVertical={12}>
      <MaterialIcons name={icon} size={20} color={muted} />
      <YStack flex={1} gap={2}>
        <Text fontSize={12} fontWeight="500" color="$muted">
          {label}
        </Text>
        <Text testID={testID} fontSize={14} fontWeight="600" color="$color">
          {value}
        </Text>
      </YStack>
    </XStack>
  );
}

/** One fact as "label … value" on a single line, no glyph. */
function SplitRow({ label, value, testID }: Readonly<InfoRowProps>) {
  return (
    <XStack gap={12} alignItems="center" justifyContent="space-between" paddingVertical={10}>
      <Text fontSize={14} color="$muted">
        {label}
      </Text>
      <Text
        testID={testID}
        flexShrink={1}
        fontSize={14}
        fontWeight="600"
        color="$color"
        textAlign="right"
      >
        {value}
      </Text>
    </XStack>
  );
}

/** A card's rows as one list, a hairline between each — mWeb twin:
 * `InfoRowList` in pages/pod-pending-page/InfoRow.tsx (rule 27). */
export function InfoRowList({
  rows,
  split = false,
}: Readonly<{ rows: readonly InfoRowProps[]; split?: boolean }>) {
  const Row = split ? SplitRow : InfoRow;
  return (
    <YStack>
      {rows.map((row, index) => (
        <YStack key={row.label} borderTopWidth={index === 0 ? 0 : 1} borderTopColor="$borderColor">
          <Row {...row} />
        </YStack>
      ))}
    </YStack>
  );
}
