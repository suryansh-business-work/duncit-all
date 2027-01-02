import { useState, type ReactNode } from 'react';
import { useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { ImageViewerModal } from '@/components/ImageViewerModal';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';
import { HeroButton } from './HeroButton';
import { HeroCarousel } from './HeroCarousel';
import { heroSlides, type HeroMedia } from './heroSlides';

interface Props {
  media: HeroMedia[];
  height?: number;
  /** Show each still whole rather than cropped to the frame. */
  whole?: boolean;
  onBack: () => void;
  /** The controls' discs: a dark scrim (the club page), or the page's surface
   * (the pod page). The caller draws its own buttons the same way. */
  controls?: 'scrim' | 'surface';
  /** What the frame shows when there is no media (default: a muted calendar). */
  placeholder?: ReactNode;
  children?: ReactNode;
}

/** Shared details hero: the media carousel edge to edge, a back button and an
 * optional row of action buttons (passed as children) over it. mWeb twins:
 * club-details-page/ClubHero and pod-details-page/PodHero. */
export function DetailHero({
  media,
  height = 280,
  whole,
  onBack,
  controls = 'scrim',
  placeholder,
  children,
}: Readonly<Props>) {
  const { width } = useWindowDimensions();
  const { muted } = useThemeColors();
  const { t } = useTranslation();
  const images = heroSlides(media)
    .filter((s) => !s.video)
    .map((s) => s.url);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  return (
    <YStack>
      <HeroCarousel
        media={media}
        width={width}
        height={height}
        whole={whole}
        topRadius={0}
        placeholder={placeholder ?? <MaterialIcons name="event" size={64} color={muted} />}
        onOpen={setViewerIndex}
      >
        <YStack
          position="absolute"
          top={16}
          left={spacing.screen}
          right={spacing.screen}
          pointerEvents="box-none"
        >
          <XStack justifyContent="space-between" alignItems="center" pointerEvents="box-none">
            <HeroButton
              testID="detail-back"
              icon="arrow-back"
              label={t('mweb.common.back')}
              onPress={onBack}
              overMedia={controls === 'scrim'}
            />
            <XStack gap={8}>{children}</XStack>
          </XStack>
        </YStack>
      </HeroCarousel>
      <ImageViewerModal images={images} index={viewerIndex} onClose={() => setViewerIndex(null)} />
    </YStack>
  );
}
