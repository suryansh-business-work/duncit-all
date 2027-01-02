import type { ComponentProps } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { FieldErrorText } from '@/components/Field/fieldErrors';
import { useThemeColors } from '@/hooks/useThemeColors';

export interface SummaryNavRowProps {
  icon: ComponentProps<typeof MaterialIcons>['name'];
  title: string;
  /** What is inside, in one line. */
  subtitle?: string;
  /** Something inside needs fixing: the row turns red and says what. */
  error?: string;
  onPress: () => void;
  testID: string;
}

/** One compact checkout row that opens a sheet. mWeb twin: checkout-page/SummaryNavRow. */
export function SummaryNavRow({
  icon,
  title,
  subtitle,
  error,
  onPress,
  testID,
}: Readonly<SummaryNavRowProps>) {
  const { accent, danger, muted } = useThemeColors();
  const line = error ?? subtitle;
  return (
    <XStack
      testID={testID}
      role="button"
      tabIndex={0}
      aria-label={line ? `${title}, ${line}` : title}
      onPress={onPress}
      alignItems="center"
      gap={spacing.md}
      minHeight={56}
      paddingVertical={spacing.sm}
      borderTopWidth={1}
      borderColor="$borderColor"
      pressStyle={PRESS_STYLE.row}
    >
      <MaterialIcons name={icon} size={20} color={error ? danger : accent} />
      <YStack flex={1} minWidth={0}>
        <Text fontSize={14} fontWeight="600" color={error ? '$danger' : '$color'}>
          {title}
        </Text>
        {error ? (
          // A field error line, so a refused Pay scrolls the page to this row.
          <FieldErrorText testID={`${testID}-subtitle`}>{error}</FieldErrorText>
        ) : null}
        {!error && subtitle ? (
          <Text testID={`${testID}-subtitle`} fontSize={12} color="$muted">
            {subtitle}
          </Text>
        ) : null}
      </YStack>
      <MaterialIcons name="chevron-right" size={22} color={muted} />
    </XStack>
  );
}
