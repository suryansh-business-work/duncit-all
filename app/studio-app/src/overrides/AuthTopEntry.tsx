import { useAuthStore } from '@/stores/auth.store';
import { currentStudio } from '@studio/variant/currentStudio';
import { DeviceEntry } from '@studio/venueSmart/device/DeviceEntry';

/**
 * What `@/components/AuthTopEntry` means inside the studio apps: Venue Studio's
 * "Use as a venue device", over the top of its sign-in screens. The other apps
 * have nothing there, nor does the application page of somebody signed in.
 */
export function AuthTopEntry() {
  const signedIn = useAuthStore((s) => !!s.token);
  return currentStudio().id === 'venue' && !signedIn ? <DeviceEntry /> : null;
}
