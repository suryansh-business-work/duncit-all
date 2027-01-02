import type { ReactNode } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';

type Tone = 'info' | 'success' | 'warning' | 'error';

/** Each tone as theme tokens: MUI's <Alert severity> on the web. */
const TONES = {
  info: { fill: '$soft', color: '$color', icon: 'info-outline', ink: 'color' },
  success: {
    fill: '$successSoft',
    color: '$success',
    icon: 'check-circle-outline',
    ink: 'success',
  },
  warning: { fill: '$soft', color: '$warning', icon: 'warning-amber', ink: 'warning' },
  error: { fill: '$dangerSoft', color: '$danger', icon: 'error-outline', ink: 'danger' },
} as const;

interface Props {
  tone: Tone;
  text: string;
  title?: string;
  testID: string;
  /** An action under the words, or the lines they introduce. */
  children?: ReactNode;
}

/** One thing the partner should know before going on, in a soft box led by its tone's icon. */
export function WizardNote({ tone, text, title, testID, children }: Readonly<Props>) {
  const { fill, color, icon, ink } = TONES[tone];
  const colors = useThemeColors();
  return (
    <XStack gap={12} padding={12} borderRadius={14} backgroundColor={fill} testID={testID}>
      <MaterialIcons name={icon} size={20} color={colors[ink]} />
      <YStack flex={1} gap={8}>
        {title ? (
          <Text fontSize={14} fontWeight="700" color="$color">
            {title}
          </Text>
        ) : null}
        <Text role={tone === 'error' ? 'alert' : 'status'} fontSize={13} color={color}>
          {text}
        </Text>
        {children}
      </YStack>
    </XStack>
  );
}
