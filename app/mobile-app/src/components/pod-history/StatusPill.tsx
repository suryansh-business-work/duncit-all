import { Text, XStack } from 'tamagui';
import { radii, spacing } from '@duncit/auth-tokens';

export type PillTone = 'success' | 'primary' | 'warning' | 'default';

const INK = {
  success: '$success',
  primary: '$accent',
  warning: '$warning',
  default: '$color',
} as const;

interface Props {
  label: string;
  tone?: PillTone;
  /** On a photo the pill sits on the page ground; in a row on the soft one. */
  onPhoto?: boolean;
  testID?: string;
}

/** A booking's state in its own colour. mWeb twin: StatusPill. */
export function StatusPill({ label, tone = 'default', onPhoto = false, testID }: Readonly<Props>) {
  return (
    <XStack
      testID={testID}
      alignSelf="flex-start"
      alignItems="center"
      height={onPhoto ? 28 : 24}
      paddingHorizontal={onPhoto ? spacing.md : 10}
      borderRadius={radii.pill}
      backgroundColor={onPhoto ? '$background' : '$soft'}
    >
      <Text fontSize={onPhoto ? 13 : 12} fontWeight="700" color={INK[tone]} numberOfLines={1}>
        {label}
      </Text>
    </XStack>
  );
}
