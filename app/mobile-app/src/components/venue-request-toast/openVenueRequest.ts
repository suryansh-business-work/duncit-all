import { StackActions } from '@react-navigation/native';
import type { PendingVenueRequest } from '@duncit/utils';

import { navigationRef } from '@/navigation/navigationRef';
import { useSelectedVenueStore } from '@/stores/selected-venue.store';

/** The venue's chat answers an offer; a request from before offers is answered on the requests screen. */
export function openVenueRequest(request: PendingVenueRequest): void {
  if (!navigationRef.isReady()) return;
  if (!request.offer) {
    useSelectedVenueStore.getState().select(request.venue_id);
    navigationRef.navigate('VenueSlotRequests');
    return;
  }
  const params = { podId: request.pod_id };
  // Another request's chat replaces this one, so the screen starts fresh on it.
  if (navigationRef.getCurrentRoute()?.name === 'VenueChat') {
    navigationRef.dispatch(StackActions.replace('VenueChat', params));
    return;
  }
  navigationRef.navigate('VenueChat', params);
}
