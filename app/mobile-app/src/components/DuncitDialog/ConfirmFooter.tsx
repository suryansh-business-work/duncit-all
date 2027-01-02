import { Spinner, Text, XStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { spacing } from '@duncit/auth-tokens';

interface Props {
  cancelLabel: string;
  /** The confirm button's accessible name. */
  confirmLabel: string;
  /** What the confirm button reads — `confirmLabel` unless it says "…ing". */
  confirmText?: string;
  busy: boolean;
  /** The confirm cannot be pressed yet (Cancel still can) — say why in the dialog's body. */
  disabled?: boolean;
  destructive: boolean;
  /** A destructive confirm drawn as a red outline rather than a red fill. */
  outline?: boolean;
  cancelTestID: string;
  confirmTestID: string;
  onCancel: () => void;
  onConfirm: () => void;
}

const PILL_HEIGHT = 48;

/**
 * The two pills every confirmation ends in: an outlined Cancel and a filled
 * confirm — green, or danger for a destructive step (a red outline where the
 * screen asks for one) — that spins while the
 * action is with the server. While `busy` neither takes a press. mWeb twin:
 * the DialogActions of components/ConfirmDialog.
 */
export function ConfirmFooter({
  cancelLabel,
  confirmLabel,
  confirmText,
  busy,
  disabled = false,
  destructive,
  outline = false,
  cancelTestID,
  confirmTestID,
  onCancel,
  onConfirm,
}: Readonly<Props>) {
  const { onPrimary } = useThemeColors();
  const blocked = busy || disabled;
  const fill = destructive ? '$danger' : '$primary';
  const ink = outline ? '$danger' : onPrimary;
  return (
    <XStack gap={12}>
      <XStack
        testID={cancelTestID}
        role="button"
        aria-label={cancelLabel}
        aria-disabled={busy}
        tabIndex={0}
        onPress={busy ? undefined : onCancel}
        flex={1}
        minHeight={PILL_HEIGHT}
        padding={spacing.xs}
        alignItems="center"
        justifyContent="center"
        borderRadius={999}
        borderWidth={1}
        borderColor="$borderColor"
        opacity={busy ? 0.6 : 1}
        pressStyle={PRESS_STYLE.control}
      >
        <Text flexShrink={1} textAlign="center" fontSize={15} fontWeight="600" color="$color">
          {cancelLabel}
        </Text>
      </XStack>
      <XStack
        testID={confirmTestID}
        role="button"
        aria-label={confirmLabel}
        aria-disabled={blocked}
        aria-busy={busy}
        tabIndex={0}
        onPress={blocked ? undefined : onConfirm}
        flex={1}
        minHeight={PILL_HEIGHT}
        padding={spacing.xs}
        gap={8}
        alignItems="center"
        justifyContent="center"
        borderRadius={999}
        backgroundColor={outline ? 'transparent' : fill}
        borderWidth={outline ? 1 : 0}
        borderColor="$danger"
        opacity={blocked ? 0.7 : 1}
        pressStyle={PRESS_STYLE.solid}
      >
        {busy ? <Spinner size="small" color={ink} /> : null}
        <Text flexShrink={1} textAlign="center" fontSize={15} fontWeight="600" color={ink}>
          {confirmText ?? confirmLabel}
        </Text>
      </XStack>
    </XStack>
  );
}
