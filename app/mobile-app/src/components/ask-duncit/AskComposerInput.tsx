import { TextInput } from 'react-native';
import { Text, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  text: string;
  onChangeText: (text: string) => void;
  onFocusChange: (focused: boolean) => void;
}

/** One line of the box's text; the bar's controls are centred on it. */
const LINE_HEIGHT = 22;
const FONT_SIZE = 16;

/**
 * The composer's text. The hint is drawn by us on ONE line with an ellipsis: a
 * multiline TextInput wraps its own, which opened the box two lines tall on a
 * narrow phone.
 */
export function AskComposerInput({ text, onChangeText, onFocusChange }: Readonly<Props>) {
  const { t } = useTranslation();
  const { color: ink } = useThemeColors();
  const placeholder = t('askDuncit.composer.placeholder');
  return (
    <YStack
      flex={1}
      minWidth={0}
      minHeight={44}
      paddingHorizontal={8}
      justifyContent="center"
      position="relative"
    >
      {text ? null : (
        <Text
          testID="ask-duncit-placeholder"
          position="absolute"
          left={8}
          right={8}
          pointerEvents="none"
          numberOfLines={1}
          ellipsizeMode="tail"
          fontSize={FONT_SIZE}
          lineHeight={LINE_HEIGHT}
          color="$muted"
          // The field already carries this as its label for a screen reader.
          aria-hidden
        >
          {placeholder}
        </Text>
      )}
      <TextInput
        testID="ask-duncit-input"
        accessibilityLabel={t('askDuncit.composer.label')}
        accessibilityHint={placeholder}
        value={text}
        onChangeText={onChangeText}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        multiline
        style={{
          maxHeight: LINE_HEIGHT * 5,
          paddingVertical: 0,
          color: ink,
          fontSize: FONT_SIZE,
          lineHeight: LINE_HEIGHT,
        }}
      />
    </YStack>
  );
}
