import { Image } from 'expo-image';
import { Text, YStack } from 'tamagui';
import { radii } from '@duncit/auth-tokens';
import { spacedVenuePairingCode, spokenVenuePairingCode, venuePairingClock } from '@duncit/utils';

import type { CreateVenueSmartPairingCodeMutation } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';

import { useCountdown } from './useCountdown';

/** Big enough to scan from an arm's length. */
const QR_SIZE = 240;

/**
 * One QR for the other phone to scan, with the one thing to do there, how long
 * it still works and, for a phone that cannot scan, the six digits to type.
 * Once it runs out it says so; the caller offers a new one.
 */
export function PairingCodeView({
  pairing,
  waiting = false,
}: Readonly<{
  pairing: CreateVenueSmartPairingCodeMutation['createVenuePairingCode'];
  /** This screen moves on by itself once the phone joins: say that it is waiting. */
  waiting?: boolean;
}>) {
  const { t } = useTranslation();
  const { code, qr_data_url: qr, expires_at: expiresAt } = pairing;
  const left = useCountdown(expiresAt);
  const expired = left === 0;
  return (
    <YStack alignItems="center" gap={12} paddingVertical={8}>
      <Text fontSize={15} color="$color" textAlign="center">
        {t('venueSmartCameras.devices.pair.qrHowTo')}
      </Text>
      <YStack borderRadius={radii.md} overflow="hidden" opacity={expired ? 0.2 : 1}>
        <Image
          testID="venue-smart-pair-qr"
          source={{ uri: qr }}
          accessibilityLabel={t('venueSmartCameras.devices.pair.qrAlt')}
          style={{ width: QR_SIZE, height: QR_SIZE }}
          contentFit="contain"
        />
      </YStack>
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
      {waiting && !expired ? (
        <Text testID="venue-smart-pair-waiting" role="status" fontSize={14} color="$muted">
          {t('venueSmartCameras.devices.pair.waiting')}
        </Text>
      ) : null}
      <Text fontSize={14} color="$muted" textAlign="center">
        {t('venueSmartCameras.devices.pair.orCode')}
      </Text>
      <Text
        testID="venue-smart-pair-code"
        aria-label={spokenVenuePairingCode(code)}
        fontSize={32}
        fontWeight="800"
        letterSpacing={4}
        color={expired ? '$muted' : '$color'}
        textDecorationLine={expired ? 'line-through' : 'none'}
      >
        {spacedVenuePairingCode(code)}
      </Text>
    </YStack>
  );
}
