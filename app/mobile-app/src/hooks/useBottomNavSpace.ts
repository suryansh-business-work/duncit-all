import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dock } from '@duncit/auth-tokens';

import { useLiveBarStore } from '@/stores/live-bar.store';
import { useVenueToastStore } from '@/stores/venue-toast.store';

/**
 * Room the floating {@link BottomNav} bar takes, excluding the device safe-area
 * inset: the bar and the gap under it.
 */
export const BOTTOM_NAV_BASE_HEIGHT = dock.height + dock.gap;

/**
 * The bottom system inset, in dp — on Android this IS the navigation bar, and
 * reading it is how the app "detects" which one the device uses: roughly 48 for
 * the 3-button bar, 16 for the gesture pill, and 0 when it is hidden or the
 * phone has none. It is measured per device at runtime, so nothing here needs a
 * height table.
 *
 * Every bottom-anchored element has to add this itself: since Expo SDK 54 the
 * app always draws edge-to-edge (`edgeToEdgeEnabled` cannot be turned off from
 * Android 16 / targetSdk 36), so the system bar is painted OVER the window
 * rather than shrinking it. Anything flush to `bottom: 0` without this sits
 * underneath the nav bar and gets clipped.
 */
export function useBottomInset(): number {
  return useSafeAreaInsets().bottom;
}

/**
 * Vertical space a scrollable tab screen must reserve at the bottom so its last
 * item clears the floating bottom navigation (bug 7). Uses the device's
 * safe-area inset instead of a hardcoded number, so it adapts to gesture bars /
 * notched devices on every platform. While Home's live bar is showing, its room
 * is reserved too, so the create button and the nudges stand above it; so is the
 * room of a venue owner's waiting-requests card.
 */
export function useBottomNavSpace(extra = 16): number {
  const insets = useSafeAreaInsets();
  const liveBar = useLiveBarStore((s) => s.height);
  const venueToast = useVenueToastStore((s) => s.height);
  return BOTTOM_NAV_BASE_HEIGHT + insets.bottom + extra + liveBar + venueToast;
}
