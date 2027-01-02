import type { ReactNode } from 'react';
import { Text, YStack } from 'tamagui';

type Tone = 'info' | 'success' | 'warning' | 'error';

/** Each tone as theme tokens: MUI's <Alert severity> on the web. */
const TONES = {
  info: { fill: '$soft', color: '$color' },
  success: { fill: '$successSoft', color: '$success' },
  warning: { fill: '$soft', color: '$warning' },
  error: { fill: '$dangerSoft', color: '$danger' },
} as const;

interface Props {
  tone: Tone;
  text: string;
  title?: string;
  testID: string;
  /** An action under the words, or the lines they introduce. */
  children?: ReactNode;
}

/** One thing the partner should know before going on, in a soft box. */
export function WizardNote({ tone, text, title, testID, children }: Readonly<Props>) {
  const { fill, color } = TONES[tone];
  return (
    <YStack gap={8} padding={12} borderRadius={14} backgroundColor={fill} testID={testID}>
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
  );
}
