import { Spinner, XStack } from 'tamagui';

import { MOBILE, RADII } from '@/constants/design';
import { Glyph } from '@/components/mobile/Glyph';
import type { IconName } from '@/components/mobile/EmptyState';
import { haptics } from '@/services/haptics';

interface Props {
  icon: IconName;
  /** What it does, read out by screen readers (the button has no visible label). */
  label: string;
  onPress: () => void;
  /** The caret sits in this formatting: drawn pressed, and announced as selected. */
  active?: boolean;
  disabled?: boolean;
  busy?: boolean;
  testID: string;
}

/** One formatting button: a touch target wide, pressed while the caret is in its formatting. */
export function ToolbarButton({
  icon,
  label,
  onPress,
  active = false,
  disabled = false,
  busy = false,
  testID,
}: Readonly<Props>) {
  const off = disabled || busy;
  const press = () => {
    haptics.tap();
    onPress();
  };
  return (
    <XStack
      accessible
      role="button"
      aria-label={label}
      aria-selected={active}
      aria-disabled={off}
      aria-busy={busy}
      onPress={off ? undefined : press}
      width={MOBILE.touch}
      height={MOBILE.touch}
      borderRadius={RADII.sm}
      alignItems="center"
      justifyContent="center"
      backgroundColor={active ? '$primarySoft' : 'transparent'}
      opacity={disabled ? 0.4 : 1}
      pressStyle={{ backgroundColor: '$hover' }}
      testID={testID}
    >
      {busy ? (
        <Spinner size="small" color="$accentText" />
      ) : (
        <Glyph icon={{ name: icon }} ink={active ? 'onPrimarySoft' : 'color'} />
      )}
    </XStack>
  );
}
