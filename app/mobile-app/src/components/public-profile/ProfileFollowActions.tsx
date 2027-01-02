import { YStack } from 'tamagui';
import { followButtonLabelKey, type FollowStatus } from '@duncit/utils';

import { FollowStatusButton } from '@/components/FollowStatusButton';
import { useTranslation } from '@/hooks/useTranslation';

interface Props {
  followStatus: FollowStatus;
  /** The other direction of the edge — this person follows the viewer. */
  followsViewer: boolean;
  followBusy: boolean;
  onToggleFollow: () => Promise<void>;
}

/**
 * The viewer's follow button on a profile. It is read from the profile itself,
 * never from a notification: `followStatus` drives Follow / Follow Back /
 * Requested / Following. An inbound ask has its own card, ProfileFollowRequest.
 * Twin of mWeb's ProfileFollowActions (rule 27).
 */
export function ProfileFollowActions({
  followStatus,
  followsViewer,
  followBusy,
  onToggleFollow,
}: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <YStack alignSelf="stretch" alignItems="center">
      <FollowStatusButton
        fullWidth
        status={followStatus}
        label={t(followButtonLabelKey(followStatus, followsViewer))}
        busy={followBusy}
        onPress={() => {
          onToggleFollow().catch(() => undefined);
        }}
      />
    </YStack>
  );
}
