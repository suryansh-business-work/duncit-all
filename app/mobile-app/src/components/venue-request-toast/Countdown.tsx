import { useEffect, useState } from 'react';
import { Text } from 'tamagui';
import { formatCountdown, isVenueRequestUrgent, tickCountdown } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  /** When the request cancels itself, on this device's clock. */
  cancelsAt: number;
}

/** The time left, ticking each second: the warning colour, then the error colour near the end. */
export function Countdown({ cancelsAt }: Readonly<Props>) {
  const { t } = useTranslation();
  const [left, setLeft] = useState(() => cancelsAt - Date.now());
  useEffect(() => tickCountdown(cancelsAt, setLeft), [cancelsAt]);
  const time = formatCountdown(left);
  return (
    <Text
      testID="venue-request-countdown"
      role="timer"
      aria-label={`${t('mweb.venueRequestToast.timeLeft')} ${time}`}
      fontSize={16}
      fontWeight="700"
      fontVariant={['tabular-nums']}
      color={isVenueRequestUrgent(left) ? '$danger' : '$warning'}
    >
      {time}
    </Text>
  );
}
