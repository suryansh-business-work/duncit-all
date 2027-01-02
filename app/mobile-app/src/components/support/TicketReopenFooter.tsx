import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';

import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { spacing } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

interface Props {
  /** Resolved/closed ticket within the reopen window. */
  reopenable: boolean;
  /** Resolved/closed ticket whose reopen window has passed. */
  expired: boolean;
  deadlineLabel: string;
  onReopen: () => void;
}

/** Reopen action (within window) or the expired note for a resolved ticket (Bug 3/11). */
export function TicketReopenFooter({
  reopenable,
  expired,
  deadlineLabel,
  onReopen,
}: Readonly<Props>) {
  const { t } = useTranslation();
  const { primary } = useThemeColors();

  if (reopenable) {
    return (
      <YStack margin={12} marginBottom={0} gap={4}>
        <XStack
          testID="ticket-reopen"
          role="button"
          tabIndex={0}
          aria-label={t('mweb.support.reOpenTicket')}
          onPress={onReopen}
          height={44}
          alignItems="center"
          justifyContent="center"
          gap={8}
          borderRadius={999}
          borderWidth={1}
          borderColor="$primary"
          pressStyle={PRESS_STYLE.control}
        >
          <MaterialIcons name="replay" size={18} color={primary} />
          <Text fontSize={13} fontWeight="600" color="$accent">
            Re-open ticket
          </Text>
        </XStack>
        {deadlineLabel ? (
          <Text testID="ticket-reopen-until" fontSize={11} color="$muted" textAlign="center">
            You can reopen until {deadlineLabel}
          </Text>
        ) : null}
      </YStack>
    );
  }

  if (expired) {
    return (
      <Text
        testID="ticket-reopen-expired"
        fontSize={11}
        color="$muted"
        textAlign="center"
        paddingHorizontal={spacing.screen}
        paddingTop={8}
      >
        The re-open window has passed — start a new ticket if you still need help.
      </Text>
    );
  }

  return null;
}
