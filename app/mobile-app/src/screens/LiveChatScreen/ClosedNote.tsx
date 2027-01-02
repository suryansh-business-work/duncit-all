import { Text, YStack } from 'tamagui';

import { spacing } from '@duncit/auth-tokens';
import { useSupportTicketFlags } from '@/hooks/useSupportTicketFlags';

const RESOLVED_NOTE = 'This conversation has been marked as resolved.';
const EXPIRED_NOTE =
  'This chat is resolved. The re-open window has passed — start a new chat if you still need help.';

interface Props {
  reopenAllowed: boolean;
  deadlineLabel: string;
}

/**
 * The note shown under a resolved chat (B7) — the composer is locked, so the
 * copy no longer invites sending; it can still be re-opened within the window.
 */
export function ClosedNote({ reopenAllowed, deadlineLabel }: Readonly<Props>) {
  // With re-opening switched off there is no window to have passed: just resolved.
  const { reopenOn } = useSupportTicketFlags();
  return (
    <YStack
      alignItems="center"
      margin={12}
      padding={12}
      gap={spacing.xs}
      borderRadius={18}
      backgroundColor="$soft"
    >
      <Text testID="chat-closed-note" fontSize={12} color="$muted" textAlign="center">
        {reopenAllowed || !reopenOn ? RESOLVED_NOTE : EXPIRED_NOTE}
      </Text>
      {reopenAllowed && deadlineLabel ? (
        <Text testID="chat-reopen-deadline" fontSize={11} color="$muted" textAlign="center">
          You can reopen until {deadlineLabel}
        </Text>
      ) : null}
    </YStack>
  );
}
