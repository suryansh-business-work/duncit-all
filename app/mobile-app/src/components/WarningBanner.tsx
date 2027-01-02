import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { withAlpha } from '@/constants/survey-palette';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  /** One paragraph, or one line per point. */
  text: string | readonly string[];
  /** A short heading above the text. */
  title?: string;
  testID: string;
}

/** A standing warning the reader must not miss — the app's MUI `Alert severity="warning"`. */
export function WarningBanner({ text, title, testID }: Readonly<Props>) {
  const { warning } = useThemeColors();
  return (
    <XStack
      testID={testID}
      role="alert"
      gap={10}
      alignItems="flex-start"
      backgroundColor={withAlpha(warning, 0.12)}
      borderColor={warning}
      borderWidth={1}
      borderRadius={16}
      padding={12}
    >
      <MaterialIcons name="warning-amber" size={20} color={warning} />
      <YStack flex={1} gap={4}>
        {title ? (
          <Text fontSize={14} fontWeight="700" color="$color">
            {title}
          </Text>
        ) : null}
        {[text].flat().map((line) => (
          <Text key={line} fontSize={13} color="$color">
            {line}
          </Text>
        ))}
      </YStack>
    </XStack>
  );
}
