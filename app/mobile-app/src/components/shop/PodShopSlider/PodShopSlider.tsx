import { useEffect, useRef, useState } from 'react';
import { FlatList, useWindowDimensions } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { XStack, YStack } from 'tamagui';
import { PRESS_STYLE } from '@duncit/buttons-native';
import { logs } from '@duncit/logs';

import { AppImage } from '@/components/AppImage';
import { ReelVideo } from '@/components/explore/ReelVideo';
import { PodShopSliderDocument } from '@/graphql/shop';
import { graphqlRequest } from '@/services/graphql.client';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useThemeColors } from '@/hooks/useThemeColors';
import { useTranslation } from '@/hooks/useTranslation';

import { SlideOverlay } from './SlideOverlay';
import { SliderArrow } from './SliderArrow';
import type { SliderMedia } from './types';

const SLIDE_HEIGHT = 300;
const AUTOPLAY_MS = 4500;

/** The Pod Shop hero (image/video + admin overlay copy/CTA), edge to edge —
 * admin-managed from the products portal. It turns its own pages until the
 * buyer pauses it (or the device asks for less motion). Hidden until media is
 * configured. RN twin of mWeb's shop-page slider. */
export function PodShopSlider() {
  const { t } = useTranslation();
  const { color: ink, surface } = useThemeColors();
  const { width } = useWindowDimensions();
  const reduceMotion = useReduceMotion();
  const [media, setMedia] = useState<SliderMedia[]>([]);
  const [index, setIndex] = useState(0);
  const [pausedByUser, setPausedByUser] = useState<boolean | null>(null);
  const listRef = useRef<FlatList<SliderMedia>>(null);
  const playing = media.length > 1 && !(pausedByUser ?? reduceMotion);

  // Re-armed on every page, so a swipe gets the full pause before the next turn.
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => {
      const next = (index + 1) % media.length;
      listRef.current?.scrollToOffset({ offset: next * width, animated: true });
      setIndex(next);
    }, AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [playing, index, media.length, width]);

  useEffect(() => {
    let active = true;
    graphqlRequest(PodShopSliderDocument, undefined, { auth: true })
      .then((data) => {
        if (!active) return;
        const items = data.branding.pod_shop_slider.map((m) => ({
          url: m.url,
          type: String(m.type),
          order: m.order,
          heading: m.heading ?? '',
          subheading: m.subheading ?? '',
          cta_label: m.cta_label ?? '',
          cta_url: m.cta_url ?? '',
        }));
        setMedia(items.sort((a, b) => a.order - b.order));
      })
      // A failed slider stays hidden (it is decoration) but is never swallowed.
      .catch((error: unknown) => logs.mobileApp.error('PodShopSlider', 'load', { error }));
    return () => {
      active = false;
    };
  }, []);

  const goToIndex = (next: number) => {
    const clamped = Math.max(0, Math.min(media.length - 1, next));
    listRef.current?.scrollToOffset({ offset: clamped * width, animated: true });
    setIndex(clamped);
  };

  if (media.length === 0) return null;

  return (
    <YStack testID="pod-shop-slider" width={width} height={SLIDE_HEIGHT} backgroundColor="$soft">
      <FlatList
        ref={listRef}
        testID="pod-shop-slider-list"
        data={media}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item, i) => `${i}-${item.url}`}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item, index: i }) => (
          <YStack testID={`pod-shop-slide-${i}`} width={width} height={SLIDE_HEIGHT}>
            {item.type === 'VIDEO' ? (
              <ReelVideo
                url={item.url}
                isActive={i === index}
                testID={`pod-shop-slide-video-${i}`}
              />
            ) : (
              <AppImage
                source={{ uri: item.url }}
                style={{ width, height: SLIDE_HEIGHT }}
                resizeMode="cover"
                accessibilityLabel={item.heading || t('mweb.shop.title')}
              />
            )}
            <SlideOverlay media={item} />
          </YStack>
        )}
      />
      {media.length > 1 ? (
        <>
          <XStack
            testID="pod-shop-slider-dots"
            position="absolute"
            bottom={12}
            left={0}
            right={0}
            justifyContent="center"
            gap={8}
            pointerEvents="none"
          >
            {media.map((item, i) => (
              <YStack
                key={`${i}-${item.url}`}
                testID={`pod-shop-slider-dot-${i}`}
                width={i === index ? 20 : 6}
                height={6}
                borderRadius={999}
                backgroundColor={i === index ? '#ffffff' : 'rgba(255,255,255,0.5)'}
              />
            ))}
          </XStack>
          <XStack
            testID="slideshow-toggle"
            role="button"
            tabIndex={0}
            aria-label={playing ? t('mweb.a11y.pauseSlideshow') : t('mweb.a11y.playSlideshow')}
            onPress={() => setPausedByUser(playing)}
            position="absolute"
            top={12}
            right={12}
            width={32}
            height={32}
            hitSlop={6}
            alignItems="center"
            justifyContent="center"
            borderRadius={999}
            backgroundColor="$surface"
            pressStyle={PRESS_STYLE.control}
          >
            <MaterialIcons name={playing ? 'pause' : 'play-arrow'} size={20} color={ink} />
          </XStack>
        </>
      ) : null}
      {media.length > 1 && index > 0 ? (
        <SliderArrow
          testID="pod-shop-slider-prev"
          direction="left"
          label={t('ui.scrollRail.previous')}
          color={ink}
          surface={surface}
          onPress={() => goToIndex(index - 1)}
        />
      ) : null}
      {media.length > 1 && index < media.length - 1 ? (
        <SliderArrow
          testID="pod-shop-slider-next"
          direction="right"
          label={t('ui.scrollRail.next')}
          color={ink}
          surface={surface}
          onPress={() => goToIndex(index + 1)}
        />
      ) : null}
    </YStack>
  );
}
