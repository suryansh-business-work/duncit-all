import { Text } from 'tamagui';
import type { StudioAppTarget } from '@duncit/utils';

import { StudioAppCard } from '@/components/StudioAppCard/StudioAppCard';
import { useTranslation } from '@/hooks/useTranslation';

/** The studio app that films with this phone. */
const VENUE_STUDIO: StudioAppTarget = { mode: 'VENUE' };

/** The venue this phone would film for; the Duncit app has no use for it. */
export interface ThisPhoneCameraEntryProps {
  venueId: string;
}

/**
 * Under "This phone" in Add a camera: the Duncit app cannot film, so it says
 * where to do it and shows the way to get Venue Studio (from the Tech portal's
 * store links). Venue Studio swaps this specifier
 * (`@/venueSmart/cameras/ThisPhoneCameraEntry`) for its own one-tap entry
 * (metro, jest and tsconfig agree).
 */
export function ThisPhoneCameraEntry(_props: Readonly<ThisPhoneCameraEntryProps>) {
  const { t } = useTranslation();
  return (
    <>
      <Text testID="venue-smart-camera-this-phone" role="status" fontSize={14} color="$color">
        {t('venueSmartCameras.cameras.add.thisPhoneHowTo')}
      </Text>
      <StudioAppCard target={VENUE_STUDIO} testID="venue-smart-camera-get-studio" />
    </>
  );
}
