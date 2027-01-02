import type { LayoutChangeEvent } from 'react-native';
import { Text, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';
import { inviteOutcomeKey } from '@duncit/utils';

import { DuncitButton } from '@/components/DuncitButton';
import { PinnedBottomBar } from '@/components/PinnedBottomBar';
import type { InviteResult } from '@/hooks/useContactsInvite';
import { useTranslation } from '@/hooks/useTranslation';
import { toErrorMessage } from '@/utils/errors';

interface Props {
  selectedCount: number;
  busy: boolean;
  /** What the last press did — the app has no toast, so it is said in place. */
  result: InviteResult | null;
  error?: unknown;
  onInviteSelected: () => void;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** The button that sends the ticked invites, pinned to the foot of the invite
 * list, with what the last press did above it. Each row carries its own Invite.
 * Twin of mWeb's `ContactsInviteBar` (rule 27). */
export function ContactsInviteBar({
  selectedCount,
  busy,
  result,
  error,
  onInviteSelected,
  onLayout,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <PinnedBottomBar testID="contacts-invite-bar" onLayout={onLayout}>
      <YStack flex={1} gap={spacing.sm}>
        {result ? (
          <Text
            testID="contacts-invite-result"
            role="status"
            fontSize={13}
            color={result.sent > 0 ? '$success' : '$danger'}
          >
            {t(inviteOutcomeKey(result), { count: result.sent })}
          </Text>
        ) : null}
        {error ? (
          <Text testID="contacts-invite-error" role="alert" fontSize={13} color="$danger">
            {toErrorMessage(error)}
          </Text>
        ) : null}
        <DuncitButton
          testID="contacts-invite-selected"
          label={t('mweb.contacts.inviteSelected', { vars: { count: selectedCount } })}
          variant="solid"
          size="lg"
          fullWidth
          disabled={selectedCount === 0}
          loading={busy}
          onPress={onInviteSelected}
        />
      </YStack>
    </PinnedBottomBar>
  );
}
