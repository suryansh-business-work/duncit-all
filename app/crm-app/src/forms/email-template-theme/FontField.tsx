import { Platform } from 'react-native';
import { useController, type Control } from 'react-hook-form';
import { MaterialIcons } from '@expo/vector-icons';
import { Label, Text, XStack, YStack, useTheme } from 'tamagui';

import { MOBILE } from '@/constants/design';
import { haptics } from '@/services/haptics';
import type { EmailThemeValues } from './email-template-theme.types';

export interface EmailFont {
  key: string;
  label: string;
  /** The CSS font stack, its own face first. */
  stack: string;
}

/** The email fonts each system ships; the rest are web fonts no phone has, so they show in the app's face. */
const INSTALLED: Partial<Record<typeof Platform.OS, ReadonlySet<string>>> = {
  ios: new Set(['Georgia', 'Helvetica', 'Arial', 'Times New Roman', 'Verdana', 'Trebuchet MS']),
};

/** The font's own face when this phone has it. */
export function installedFace(stack: string): string | undefined {
  const [first = ''] = stack.split(',');
  const face = first.trim().replaceAll("'", '').replaceAll('"', '');
  return INSTALLED[Platform.OS]?.has(face) ? face : undefined;
}

interface Props {
  control: Control<EmailThemeValues>;
  name: 'heading_font' | 'body_font';
  label: string;
  fonts: readonly EmailFont[];
}

/** Pick a font; each is shown in its own face where the phone has it, as the portal's list does. */
export function FontField({ control, name, label, fonts }: Readonly<Props>) {
  const theme = useTheme();
  const { field, fieldState } = useController({ control, name });
  return (
    <YStack gap="$1">
      <Label fontWeight="600">{label}</Label>
      <YStack role="radiogroup" aria-label={label}>
        {fonts.map((font) => {
          const selected = field.value === font.key;
          return (
            <XStack
              key={font.key}
              accessible
              role="radio"
              aria-checked={selected}
              aria-label={font.label}
              onPress={() => {
                if (!selected) haptics.tap();
                field.onChange(font.key);
              }}
              minHeight={MOBILE.touch}
              alignItems="center"
              gap="$3"
              testID={`theme-${name}-${font.key}`}
            >
              <MaterialIcons
                name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
                size={MOBILE.iconSm}
                color={selected ? theme.primary?.val : theme.muted?.val}
              />
              <Text
                flex={1}
                fontSize="$5"
                style={{ fontFamily: installedFace(font.stack) }}
                testID={`theme-${name}-${font.key}-label`}
              >
                {font.label}
              </Text>
            </XStack>
          );
        })}
      </YStack>
      {fieldState.error ? (
        <Text color="$danger" fontSize="$2" role="alert">
          {fieldState.error.message}
        </Text>
      ) : null}
    </YStack>
  );
}
