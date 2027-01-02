import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { SPLASH_TIMING } from '@duncit/utils';

import { AppImage } from '@/components/AppImage';

/** Full-bleed muted looping splash video (Branding → 1B Mobile App). */
export function SplashVideo({ url }: Readonly<{ url: string }>) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return (
    <VideoView
      testID="splash-video"
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
    />
  );
}

interface SplashImageProps {
  url: string;
  /** Where the full-screen crop is anchored, % from the top. */
  focusY: number;
  reduceMotion: boolean;
  /** The art is on screen, or never will be. */
  onShown: () => void;
}

/** The splash art over the whole screen, pushing slowly in. */
export function SplashImage({ url, focusY, reduceMotion, onShown }: Readonly<SplashImageProps>) {
  const [zoom] = useState(() => new Animated.Value(1));

  useEffect(() => {
    if (reduceMotion) {
      zoom.setValue(1);
      return undefined;
    }
    const push = Animated.timing(zoom, {
      toValue: SPLASH_TIMING.zoomTo,
      duration: SPLASH_TIMING.zoom,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    push.start();
    return () => push.stop();
  }, [zoom, reduceMotion]);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ scale: zoom }] }]}>
      <AppImage
        testID="splash-image"
        source={{ uri: url }}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        cropFrom={{ top: `${focusY}%`, left: '50%' }}
        onLoad={onShown}
        onError={onShown}
      />
    </Animated.View>
  );
}
