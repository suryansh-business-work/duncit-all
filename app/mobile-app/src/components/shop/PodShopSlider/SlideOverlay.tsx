import { Linking, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MEDIA_SCRIM } from '@duncit/utils';
import { Text, XStack, YStack } from 'tamagui';
import { spacing } from '@duncit/auth-tokens';

import { PRESS_STYLE } from '@duncit/buttons-native';

import { navigationRef } from '@/navigation/navigationRef';
import { openNotificationTarget, resolveNotificationLink } from '@/utils/notification-link';

import type { SliderMedia } from './types';

const SCRIM_COLORS = [MEDIA_SCRIM.clear, MEDIA_SCRIM.text] as const;
const SCRIM_STOPS = [0.3, 1] as const;

/** Open a slide CTA target: an in-app path goes to its screen (as mWeb's router
 * does), anything else — a web link or a deep link — to the system. */
export function openSliderCta(url: string): void {
  const target = url.trim();
  if (!target) return;
  if (target.startsWith('/')) {
    if (navigationRef.isReady()) {
      openNotificationTarget(navigationRef, resolveNotificationLink(target));
    }
    return;
  }
  Linking.openURL(target).catch(() => undefined);
}

/** Overlay copy + CTA at the foot of a slide; hoisted so it isn't redefined each render. */
export function SlideOverlay({ media }: Readonly<{ media: SliderMedia }>) {
  if (!media.heading && !media.subheading && !media.cta_label) return null;
  return (
    <YStack
      position="absolute"
      top={0}
      bottom={0}
      left={0}
      right={0}
      justifyContent="flex-end"
      alignItems="flex-start"
      paddingHorizontal={spacing.screen}
      paddingBottom={32}
    >
      <LinearGradient
        colors={SCRIM_COLORS}
        locations={SCRIM_STOPS}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {media.heading ? (
        <Text
          role="heading"
          fontSize={34}
          lineHeight={38}
          fontWeight="700"
          color="#ffffff"
          maxWidth={280}
        >
          {media.heading}
        </Text>
      ) : null}
      {media.subheading ? (
        <Text fontSize={15} color="#ffffff" marginTop={8}>
          {media.subheading}
        </Text>
      ) : null}
      {media.cta_label ? (
        <XStack
          testID="pod-shop-slide-cta"
          role="button"
          tabIndex={0}
          aria-label={media.cta_label}
          onPress={() => openSliderCta(media.cta_url)}
          marginTop={12}
          paddingHorizontal={24}
          paddingVertical={12}
          borderRadius={999}
          backgroundColor="#ffffff"
          pressStyle={PRESS_STYLE.control}
        >
          <Text fontSize={14} fontWeight="700" color="#212121">
            {media.cta_label}
          </Text>
        </XStack>
      ) : null}
    </YStack>
  );
}
