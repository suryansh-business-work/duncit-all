import { currentStudio } from '@studio/variant/currentStudio';
import { DeviceEntry } from '@studio/venueSmart/device/DeviceEntry';

/**
 * What `@/components/AuthTopEntry` means inside the studio apps: Venue Studio's
 * "Use as a venue device", over the top of its sign-in screens. The other apps
 * have nothing there.
 */
export function AuthTopEntry() {
  return currentStudio().id === 'venue' ? <DeviceEntry /> : null;
}
