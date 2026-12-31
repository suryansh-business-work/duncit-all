import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { YStack } from 'tamagui';

import { AdSlot } from '@/components/ads/AdSlot';
import { ChatPreviewCard } from '@/components/chat-preview/ChatPreviewCard';
import { PodContactSupportLink } from '@/components/details/PodContactSupportLink';
import { AIRY_SPACE } from '@/components/ui-standard';
import type { PodDetail } from '@/hooks/useDetails';
import type { RootStackParamList } from '@/navigation/types';

interface Props {
  pod: PodDetail;
  navigation: NativeStackNavigationProp<RootStackParamList>;
  /** The chat re-reads when the viewer's booking changes. */
  membershipStatus?: string;
  isExpired: boolean;
}

/** The foot of the pod's page: its chat, the sponsored banner and the help row. */
export function PodDetailsFooter({
  pod,
  navigation,
  membershipStatus,
  isExpired,
}: Readonly<Props>) {
  return (
    <>
      {/* 8 more than the card's own 16: the page's gutter. */}
      <YStack paddingHorizontal={8}>
        <ChatPreviewCard
          kind="POD"
          id={pod.id}
          reloadKey={membershipStatus}
          isExpired={isExpired}
          onOpen={() => navigation.navigate('ChatRoom', { podId: pod.id, title: pod.pod_title })}
        />
      </YStack>
      <YStack>
        <YStack paddingHorizontal={AIRY_SPACE.gutter}>
          <AdSlot position="POD_DETAILS" variant="banner" />
        </YStack>
        <PodContactSupportLink
          onPress={() =>
            navigation.navigate('SupportTickets', { podId: pod.id, podTitle: pod.pod_title })
          }
        />
      </YStack>
    </>
  );
}
