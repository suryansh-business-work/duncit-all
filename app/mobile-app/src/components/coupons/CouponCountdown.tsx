import { useEffect, useState } from 'react';
import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack } from 'tamagui';
import { formatCountdown, isVenueRequestUrgent, tickCountdown } from '@duncit/utils';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

/** The time a code has left, ticking each second: the warning colour, then the error colour in the last hour. */
export function CouponCountdown({ endsAt }: Readonly<{ endsAt: number }>) {
  const { t } = useTranslation();
  const { warning, danger } = useThemeColors();
  const [left, setLeft] = useState(() => endsAt - Date.now());
  useEffect(() => tickCountdown(endsAt, setLeft), [endsAt]);
  const time = formatCountdown(left);
  const urgent = isVenueRequestUrgent(left);
  return (
    <XStack
      testID="coupon-countdown"
      role="timer"
      aria-label={`${t('mweb.coupons.endsIn')} ${time}`}
      alignItems="center"
      gap={4}
    >
      <MaterialIcons name="timer" size={18} color={urgent ? danger : warning} />
      <Text fontSize={14} color={urgent ? '$danger' : '$warning'}>
        {t('mweb.coupons.endsIn')}
      </Text>
      <Text
        fontSize={16}
        fontWeight="700"
        fontVariant={['tabular-nums']}
        color={urgent ? '$danger' : '$warning'}
      >
        {time}
      </Text>
    </XStack>
  );
}
