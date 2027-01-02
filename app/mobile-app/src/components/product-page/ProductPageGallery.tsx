import { useState } from 'react';
import { FlatList, useWindowDimensions } from 'react-native';
import { XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';

import { AppImage } from '@/components/AppImage';
import { useTranslation } from '@/hooks/useTranslation';

const HEIGHT = 440;

interface Props {
  images: readonly string[];
  alt: string;
  onZoom: (index: number) => void;
}

/** The product's photos, edge to edge: one per swipe, with a dot each. Tapping
 * a photo opens the zoom viewer. RN twin of mWeb's ProductGallery. */
export function ProductPageGallery({ images, alt, onZoom }: Readonly<Props>) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [index, setIndex] = useState(0);
  return (
    <YStack height={HEIGHT} backgroundColor="$soft">
      <FlatList
        testID="product-gallery"
        data={images}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(url) => url}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => (
          <YStack
            testID={`product-detail-image-${i}`}
            role="button"
            tabIndex={0}
            aria-label={t('mweb.common.zoomImage')}
            accessibilityHint={alt}
            onPress={() => onZoom(i)}
            width={width}
            height={HEIGHT}
            pressStyle={PRESS_STYLE.surface}
          >
            <AppImage source={{ uri: item }} style={{ width, height: HEIGHT }} resizeMode="cover" />
          </YStack>
        )}
      />
      {images.length > 1 ? (
        <XStack
          testID="product-gallery-dots"
          position="absolute"
          bottom={34}
          left={0}
          right={0}
          justifyContent="center"
          gap={6}
          pointerEvents="none"
        >
          {images.map((url, dot) => (
            <YStack
              key={url}
              testID={`product-gallery-dot-${dot}`}
              width={dot === index ? 20 : 6}
              height={6}
              borderRadius={999}
              backgroundColor={dot === index ? '#ffffff' : 'rgba(255,255,255,0.5)'}
            />
          ))}
        </XStack>
      ) : null}
    </YStack>
  );
}
