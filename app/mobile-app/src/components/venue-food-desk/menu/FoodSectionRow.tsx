import { useState, type ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  /** The section's mark, before its title. */
  icon: keyof typeof MaterialIcons.glyphMap;
  title: string;
  /** What the section holds now, shown under its title. */
  summary: string;
  /** A field inside was refused: the row stays open so its message is seen. */
  invalid: boolean;
  /** A line above the row, for every row but the first. */
  divided: boolean;
  testID: string;
  children: ReactNode;
}

/** One Food Settings section as a row of the list card, opened on a press. */
export function FoodSectionRow({
  icon,
  title,
  summary,
  invalid,
  divided,
  testID,
  children,
}: Readonly<Props>) {
  const [open, setOpen] = useState(false);
  const { muted, primary } = useThemeColors();
  const expanded = open || invalid;

  return (
    <YStack borderTopWidth={divided ? 1 : 0} borderColor="$borderColor">
      <XStack
        testID={testID}
        role="button"
        aria-expanded={expanded}
        onPress={() => setOpen(!expanded)}
        alignItems="center"
        gap={spacing.sm}
        paddingVertical={spacing.md}
      >
        <MaterialIcons name={icon} size={22} color={primary} />
        <YStack flex={1}>
          <Text fontSize={15} fontWeight="700" color="$color">
            {title}
          </Text>
          {summary ? (
            <Text fontSize={12} color="$muted">
              {summary}
            </Text>
          ) : null}
        </YStack>
        <MaterialIcons name={expanded ? 'expand-less' : 'expand-more'} size={22} color={muted} />
      </XStack>
      {/* Kept mounted while folded, so what was typed or counted in it stays. */}
      <YStack display={expanded ? 'flex' : 'none'} paddingBottom={spacing.md}>
        {children}
      </YStack>
    </YStack>
  );
}
