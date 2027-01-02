import { AppImage } from '@/components/AppImage';

import { XStack, YStack } from 'tamagui';

import { SectionHeader } from '@/components/SectionHeader';
import { useTranslation } from '@/hooks/useTranslation';
import { radii } from '@duncit/auth-tokens';
import { PRESS_STYLE } from '@duncit/buttons-native';

/** How many photos the mosaic shows; "See all" opens every one in the viewer. */
const TILES = 3;
const GAP = 8;
const ROW_HEIGHT = 88;

interface Props {
  /** Every venue image, cover first — the grid renders all but the cover. */
  images: string[];
  /** Index into `images`, so the caller opens the viewer on the same list. */
  onOpen: (index: number) => void;
}

/** The venue's remaining photos as a tap-to-maximise mosaic: one large beside
 * two small. Tamagui twin of mWeb's VenueImagesGrid. */
export function VenueImagesGrid({ images, onOpen }: Readonly<Props>) {
  const { t } = useTranslation();
  if (images.length < 2) return null;
  const tiles = images.slice(1, TILES + 1);
  const rest = tiles.slice(1);
  // Explicit heights, not `aspectRatio`: inside a row Yoga would collapse the
  // tile to 0 and hide every photo.
  const tall = ROW_HEIGHT * 2 + GAP;
  const tile = (url: string, index: number, height: number) => (
    <XStack
      pressStyle={PRESS_STYLE.surface}
      key={url}
      testID="venue-gallery-image"
      role="button"
      tabIndex={0}
      aria-label={t('mweb.podDetails.viewImage')}
      onPress={() => onOpen(index)}
      height={height}
      borderRadius={radii.xs}
      backgroundColor="$soft"
      overflow="hidden"
    >
      <AppImage
        source={{ uri: url }}
        style={{ width: '100%', height: '100%' }}
        resizeMode="cover"
      />
    </XStack>
  );

  return (
    <YStack gap={10}>
      <SectionHeader
        title={t('mweb.venues.images')}
        actionLabel={t('mweb.venueDetailsPage.seeAllPhotos', { vars: { count: images.length } })}
        actionTestID="venue-gallery-see-all"
        onAction={() => onOpen(0)}
      />
      <XStack gap={GAP}>
        <YStack flex={2}>{tiles.slice(0, 1).map((url) => tile(url, 1, tall))}</YStack>
        {rest.length > 0 ? (
          <YStack flex={1} gap={GAP}>
            {rest.map((url, index) => tile(url, index + 2, rest.length === 1 ? tall : ROW_HEIGHT))}
          </YStack>
        ) : null}
      </XStack>
    </YStack>
  );
}
