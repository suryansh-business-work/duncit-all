import { Text, YStack } from 'tamagui';
import { spacedVenuePairingCode, spokenVenuePairingCode, venuePairingClock } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';

import { useCountdown } from './useCountdown';

/**
 * The pairing code, big, with how long it still works and the one thing to do
 * on the other phone. Once it runs out it says so; the dialog offers a new one.
 */
export function PairingCodeView({
  code,
  expiresAt,
}: Readonly<{ code: string; expiresAt: string }>) {
  const { t } = useTranslation();
  const left = useCountdown(expiresAt);
  const expired = left === 0;
  return (
    <YStack alignItems="center" gap={12} paddingVertical={8}>
      <Text fontSize={14} color="$muted" textAlign="center">
        {t('venueSmartCameras.devices.pair.codeLabel')}
      </Text>
      <Text
        testID="venue-smart-pair-code"
        aria-label={spokenVenuePairingCode(code)}
        fontSize={44}
        fontWeight="800"
        letterSpacing={4}
        color={expired ? '$muted' : '$color'}
        textDecorationLine={expired ? 'line-through' : 'none'}
      >
        {spacedVenuePairingCode(code)}
      </Text>
      <Text
        testID="venue-smart-pair-countdown"
        role="timer"
        fontSize={15}
        fontWeight="600"
        color={expired ? '$danger' : '$accent'}
      >
        {expired
          ? t('venueSmartCameras.devices.pair.expired')
          : t('venueSmartCameras.devices.pair.worksFor', {
              vars: { time: venuePairingClock(left) },
            })}
      </Text>
      <Text fontSize={14} color="$color" textAlign="center">
        {t('venueSmartCameras.devices.pair.howTo')}
      </Text>
    </YStack>
  );
}
