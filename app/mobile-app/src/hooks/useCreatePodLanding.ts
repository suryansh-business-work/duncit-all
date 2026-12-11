import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { PodVenueApproval } from '@/generated/graphql/graphql';
import type { useCreatePod } from '@/hooks/useCreatePod';
import type { RootStackParamList } from '@/navigation/types';
import { challengeRequired } from '@/services/challenge-setup';
import { useHomeStore } from '@/stores/home.store';
import { fireAndForget } from '@/utils/fire-and-forget';

type Publish = ReturnType<typeof useCreatePod>['publish'];

/**
 * Create Pod's last step: publish the draft, refresh the feed and land the
 * host where the new pod belongs — Hosts Management, the challenge setup when
 * the pod's category needs one, or the venue-approval waiting screen for a
 * pod still PENDING. mWeb twin: useCreatePodPublish.
 */
export function useCreatePodLanding(publish: Publish) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  return async (id: string, input: Parameters<Publish>[1]) => {
    const created = await publish(id, input);
    fireAndForget(useHomeStore.getState().fetch(true));
    // Venue bookings are instant, so a new pod comes back APPROVED and lands
    // where a live pod lands. PENDING is kept only for older pods still
    // waiting on a venue (mWeb twin).
    if (created.venue_approval_status === PodVenueApproval.Pending) {
      navigation.replace('PodPending', { podId: created.id });
    } else if (await challengeRequired(created.id)) {
      // The pod's category requires a challenge: take the host to set it up.
      navigation.replace('HostPodChallenges', { podId: created.id });
    } else {
      navigation.replace('HostManage');
    }
  };
}
