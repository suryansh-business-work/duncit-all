import { Image } from 'react-native';
import { Text, XStack, YStack } from 'tamagui';
import { light, radii, spacing } from '@duncit/auth-tokens';

import { useTranslation } from '@/hooks/useTranslation';

const NOTCH = 24;

/** The tear-off under a coming booking: the code the door scans. mWeb twin:
 * BookingTicketStub. */
export function BookingTicketStub({ qr, seats }: Readonly<{ qr: string; seats: number }>) {
  const { t } = useTranslation();
  const admits =
    seats > 1
      ? t('mweb.podHistory.ticketForSeats', { vars: { count: seats } })
      : t('mweb.podHistory.ticketForOne');
  return (
    <>
      <YStack marginHorizontal={-spacing.card} marginVertical={18} aria-hidden>
        <YStack borderTopWidth={2} borderStyle="dashed" borderColor="$borderColor" />
        {(['left', 'right'] as const).map((side) => (
          <YStack
            key={side}
            position="absolute"
            top={-NOTCH / 2}
            {...{ [side]: -NOTCH / 2 }}
            width={NOTCH}
            height={NOTCH}
            borderRadius={NOTCH / 2}
            backgroundColor="$background"
          />
        ))}
      </YStack>
      <XStack testID="ph-ticket-stub" gap={18} alignItems="center">
        {/* Dark on light in every theme: a scanner reads nothing else reliably. */}
        <Image
          accessibilityIgnoresInvertColors
          source={{ uri: qr }}
          accessibilityLabel={t('mweb.podHistory.showAtVenue')}
          style={{
            width: 130,
            height: 130,
            borderRadius: radii.xs,
            backgroundColor: light.surface,
          }}
        />
        <YStack flex={1}>
          <Text fontSize={16} fontWeight="700" color="$color" marginBottom={spacing.xs}>
            {t('mweb.podHistory.showAtVenue')}
          </Text>
          <Text fontSize={14} color="$muted">
            {admits}
          </Text>
        </YStack>
      </XStack>
    </>
  );
}
