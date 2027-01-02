import { Text } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import type { OtpTimerView } from '@/hooks/useOtpTimer';
import { TEXT_TARGET } from '@/utils/hit-slop';

interface Props {
  testID: string;
  timer: OtpTimerView;
  /** The control's own word, and what a screen reader calls it at all times. */
  label: string;
  /** Shown while the send is in flight. */
  busyLabel: string;
  busy: boolean;
  onResend: () => void;
}

/** "Resend code", dead and counting down until the server will send another. */
export function OtpResendLink({
  testID,
  timer,
  label,
  busyLabel,
  busy,
  onResend,
}: Readonly<Props>) {
  const off = busy || timer.waiting;
  return (
    <Text
      testID={testID}
      role="button"
      aria-label={label}
      aria-disabled={off}
      aria-busy={busy}
      pressStyle={PRESS_STYLE.inline}
      fontSize={14}
      fontWeight="600"
      textAlign="center"
      color={off ? '$muted' : '$accent'}
      onPress={off ? undefined : onResend}
      {...TEXT_TARGET}
    >
      {busy ? busyLabel : timer.resendText(label)}
    </Text>
  );
}
