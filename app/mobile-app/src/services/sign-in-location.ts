import { logs } from '@duncit/logs';

import { useAuthStore } from '@/stores/auth.store';
import { useLocationStore } from '@/stores/location.store';
import { useMeStore } from '@/stores/me.store';
import { detectDeviceLocation } from '@/utils/device-location';

/**
 * Right after a login or a signup: ask the OS for the device's place and make it
 * the person's city, saved to their account. Anything they picked by hand while
 * the phone was still looking wins over it.
 *
 * Answers true when they are left with no city at all — refused, not found, or
 * somewhere Duncit is not, with none saved before — so the caller lets them pick
 * one. mWeb twin: app-header/useSignInLocation.
 */
export async function setLocationAfterSignIn(token: string): Promise<boolean> {
  await useLocationStore.getState().fetch();
  const { data, select } = useLocationStore.getState();
  if (!data) return false;
  const found = await detectDeviceLocation(data.locations).catch((error: unknown) => {
    logs.mobileApp.warn('auth', 'sign-in-location', { error });
    return null;
  });
  await useMeStore.getState().fetch();
  if (useAuthStore.getState().token !== token) return false;

  const saved = useMeStore.getState().data?.me?.selected_location_id;
  const { selectedId } = useLocationStore.getState();
  if (selectedId && selectedId !== saved) return false;
  if (found?.status === 'FOUND') {
    select(found.location, found.zone);
    return false;
  }
  useLocationStore.getState().hydrateFromUser(saved);
  return !useLocationStore.getState().selectedId;
}
