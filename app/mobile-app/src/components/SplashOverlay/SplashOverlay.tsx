import { useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppImage } from '@/components/AppImage';
import { VideoView, useVideoPlayer } from 'expo-video';
import { splashMediaFor } from '@duncit/utils';

import { AuthLogo } from '@/components/AuthLogo';
import { useLoadingRegion } from '@/components/Skeleton/useLoadingRegion';
import { useBranding } from '@/hooks/useBranding';

const SPLASH_MS = 1600;
const VIDEO_SPLASH_MS = 4000;
// Logo is a share of the shorter screen edge (so it stays centred and
// proportional on any device), capped so it never dominates a tablet.
const LOGO_RATIO = 0.4;
const LOGO_MAX = 180;

/** Full-bleed muted looping splash video (Branding → 1B Mobile App). */
function SplashVideo({ url }: Readonly<{ url: string }>) {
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

/**
 * Branded boot splash shown for a beat on every cold start then removed
 * (mWeb-parity; the native expo-splash-screen only covers the binary launch,
 * not the JS boot). The media is admin-managed: a splash image or video filling
 * the whole screen when configured (its own one on an unfolded phone or tablet),
 * otherwise the brand logo — always centred and sized responsively to the
 * viewport.
 */
export function SplashOverlay({ onDone }: Readonly<{ onDone?: () => void }>) {
  const [visible, setVisible] = useState(true);
  const { width, height } = useWindowDimensions();
  const { data } = useBranding();
  const branding = data?.branding;
  const { url: splashUrl, isVideo } = splashMediaFor(
    { width, height },
    { url: branding?.mobile_splash_url, type: branding?.mobile_splash_type },
    { url: branding?.mobile_splash_fold_url, type: branding?.mobile_splash_fold_type },
  );
  const displayMs = isVideo ? VIDEO_SPLASH_MS : SPLASH_MS;
  const logoSize = Math.min(Math.round(Math.min(width, height) * LOGO_RATIO), LOGO_MAX);
  // The boot splash covers every screen for a beat; a screen reader hears
  // "Loading…" rather than silence or the half-mounted screen underneath.
  const region = useLoadingRegion();

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false);
      onDone?.();
    }, displayMs);
    return () => clearTimeout(timer);
  }, [onDone, displayMs]);

  if (!visible) return null;

  return (
    <View testID="splash-overlay" style={styles.fill} pointerEvents="none" {...region}>
      {isVideo ? <SplashVideo url={splashUrl} /> : null}
      {!isVideo && splashUrl ? (
        <AppImage
          testID="splash-image"
          source={{ uri: splashUrl }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
      ) : null}
      {splashUrl ? null : <AuthLogo size={logoSize} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F82C2E',
  },
});
