import { MaterialIcons } from '@expo/vector-icons';
import { Spinner, Text, YStack } from 'tamagui';
import { light, radii, spacing, typography } from '@duncit/auth-tokens';

import { AppImage } from '@/components/AppImage';
import { DuncitButton } from '@/components/DuncitButton';
import type { useLiveTicket } from '@/hooks/useLiveTicket';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

const QR_SIZE = 220;
const QR_STYLE = { width: QR_SIZE, height: QR_SIZE };

/** The middle of the ticket sheet: the QR until the door has scanned it, then the checked-in mark. */
export function LiveTicketStatus({ state }: Readonly<{ state: ReturnType<typeof useLiveTicket> }>) {
  const { t } = useTranslation();
  const { success } = useThemeColors();
  const { ticket, isLoading, failed, checkedIn, retry } = state;

  if (checkedIn) {
    return (
      <YStack testID="live-ticket-checked-in" alignItems="center" gap={spacing.sm} role="status">
        <MaterialIcons name="check-circle" size={64} color={success} />
        <Text fontSize={typography.size.title} fontWeight="700" color="$color">
          {t('mweb.liveRoles.checkedIn')}
        </Text>
      </YStack>
    );
  }
  if (isLoading) {
    return (
      <YStack alignItems="center" padding={spacing.xl} testID="live-ticket-loading">
        <Spinner role="progressbar" aria-label={t('mweb.a11y.loading')} color="$primary" />
      </YStack>
    );
  }
  if (failed) {
    return (
      <YStack alignItems="center" gap={spacing.md} testID="live-ticket-failed">
        <Text role="alert" fontSize={typography.size.hint} color="$danger" textAlign="center">
          {t('mweb.liveRoles.ticketFailed')}
        </Text>
        <DuncitButton
          testID="live-ticket-retry"
          label={t('mweb.liveRoles.retry')}
          variant="outline"
          size="sm"
          onPress={retry}
        />
      </YStack>
    );
  }
  if (!ticket) {
    return (
      <Text
        testID="live-ticket-none"
        fontSize={typography.size.hint}
        color="$muted"
        textAlign="center"
      >
        {t('mweb.liveRoles.noTicket')}
      </Text>
    );
  }
  return (
    <YStack alignItems="center" gap={spacing.sm}>
      {/* Dark on light in every theme: a scanner reads nothing else reliably. */}
      <YStack borderRadius={radii.lg} overflow="hidden" backgroundColor={light.surface}>
        <AppImage
          testID="live-ticket-qr"
          source={{ uri: ticket.qr_token_image }}
          style={QR_STYLE}
          resizeMode="contain"
          accessibilityLabel={t('mweb.liveRoles.qrLabel', { vars: { code: ticket.ticket_code } })}
        />
      </YStack>
      <Text fontSize={typography.size.body} fontWeight="700" color="$color">
        {ticket.ticket_code}
      </Text>
      <Text fontSize={typography.size.hint} color="$muted" textAlign="center">
        {t('mweb.liveRoles.showAtDoor')}
      </Text>
    </YStack>
  );
}
