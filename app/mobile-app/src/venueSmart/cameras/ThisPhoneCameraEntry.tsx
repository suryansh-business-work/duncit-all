import type { StudioAppTarget } from '@duncit/utils';

import { StudioAppCard } from '@/components/StudioAppCard/StudioAppCard';

/** The studio app that films with this phone. */
const VENUE_STUDIO: StudioAppTarget = { mode: 'VENUE' };

/**
 * Under "This phone" in Add a camera: the Duncit app cannot film, so it shows
 * the way to get Venue Studio (from the Tech portal's store links). Venue
 * Studio swaps this specifier (`@/venueSmart/cameras/ThisPhoneCameraEntry`)
 * for its "Count with this phone" entry (metro, jest and tsconfig agree).
 */
export function ThisPhoneCameraEntry() {
  return <StudioAppCard target={VENUE_STUDIO} testID="venue-smart-camera-get-studio" />;
}
