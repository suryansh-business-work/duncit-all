import {
  ClubChangeRequestsScreen,
  HostChangeRequestsScreen,
  VenueChangeRequestsScreen,
} from '@/screens/ChangeRequestsScreen';
import { HostDraftPodsScreen } from '@/screens/HostDraftPodsScreen';
import { HostRequestedPodsScreen } from '@/screens/HostRequestedPodsScreen';
import { Stack } from './stack';

/**
 * The Studio screens the grouped menu added (@duncit/utils studio-options):
 * Requested and Draft Pods beside Your Pods, and each studio's own Change
 * Requests. Mounted beside the core and discovery halves of the stack.
 */
export function renderStudioScreens() {
  return (
    <>
      <Stack.Screen name="HostRequestedPods" component={HostRequestedPodsScreen} />
      <Stack.Screen name="HostDraftPods" component={HostDraftPodsScreen} />
      <Stack.Screen name="VenueChangeRequests" component={VenueChangeRequestsScreen} />
      <Stack.Screen name="HostChangeRequests" component={HostChangeRequestsScreen} />
      <Stack.Screen name="ClubChangeRequests" component={ClubChangeRequestsScreen} />
    </>
  );
}
