import { MaterialIcons } from '@expo/vector-icons';
import { Text, XStack, YStack } from 'tamagui';
import type { PodMediaLabels } from '@duncit/utils';

import { ActionRow } from '@/components/host-manage/ActionRow';
import { RowGroup } from '@/components/host-manage/RowGroup';
import { usePodMediaLinkActions } from '@/hooks/usePodLinkActions';
import { useThemeColors } from '@/hooks/useThemeColors';

interface Props {
  pod: { pod_id: string; pod_title: string };
  labels: PodMediaLabels;
}

/**
 * The host's half of the screen: the link that lets the people who came add
 * their own photos.
 *
 * The SAME link the pod's ⋮ sheet hands out — both go through
 * `usePodMediaLinkActions`, so a host who copies it here and shares it there
 * sends one address, and the short link behind it is minted once per pod.
 */
export function PodMediaShareCard({ pod, labels }: Readonly<Props>) {
  const media = usePodMediaLinkActions();
  const { primary } = useThemeColors();
  const target = { id: pod.pod_id, pod_title: pod.pod_title };

  const fire = (action: (p: typeof target) => Promise<unknown>) => () => {
    // A dismissed share sheet rejects on iOS — that is the host closing it.
    action(target).catch(() => undefined);
  };

  return (
    <RowGroup>
      <XStack key="about" gap={12} paddingHorizontal={16} paddingVertical={12}>
        <MaterialIcons name="ios-share" size={22} color={primary} />
        <YStack flex={1} gap={4}>
          <Text fontSize={15} fontWeight="600" color="$color">
            {labels.shareHeading}
          </Text>
          <Text fontSize={13} color="$muted" lineHeight={18}>
            {labels.shareBody}
          </Text>
        </YStack>
      </XStack>
      <ActionRow
        key="share"
        testID="pod-media-share"
        icon="ios-share"
        tint={primary}
        label={labels.shareLink}
        onPress={fire(media.share)}
      />
      <ActionRow
        key="copy"
        testID="pod-media-copy"
        icon="content-copy"
        tint={primary}
        label={labels.copyLink}
        onPress={fire(media.copy)}
      />
    </RowGroup>
  );
}
