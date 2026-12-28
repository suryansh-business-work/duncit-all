import { Text } from 'tamagui';
import { otpExpiryText, type OtpClock } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  clock: OtpClock;
  testID?: string;
}

/**
 * "Code expires in 4:59", then that it has. Nothing before a code is sent. The RN
 * twin of `<OtpExpiry/>` in `@duncit/app-settings`.
 */
export function OtpExpiry({ clock, testID = 'otp-expiry' }: Readonly<Props>) {
  const { t } = useTranslation();
  const text = otpExpiryText(clock, t);
  if (!text) return null;
  const expired = clock.expiresIn === 0;
  // Announced once, when it expires: reading out every tick would talk over the person typing.
  return (
    <Text
      testID={testID}
      role={expired ? 'status' : 'timer'}
      fontSize={12}
      color={expired ? '$danger' : '$muted'}
    >
      {text}
    </Text>
  );
}
