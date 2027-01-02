import { Animated, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import { brand, light } from '@duncit/auth-tokens';
import { splashMediaFor } from '@duncit/utils';

import { AuthLogo } from '@/components/AuthLogo';
import { useLoadingRegion } from '@/components/Skeleton/useLoadingRegion';
import { useReduceMotion } from '@/hooks/useReduceMotion';
// By this alias, not './useSplashSource': a studio app answers it with its own.
import { useSplashSource } from '@/components/SplashOverlay/useSplashSource';
import { SplashBoundary } from './SplashBoundary';
import { SplashImage, SplashVideo } from './SplashMedia';
import { SplashLoader } from './SplashLoader';
import { useSplashGate } from './useSplashGate';

// The admin logo is a share of the shorter screen edge (so it stays centred and
// proportional on any device), capped so it never dominates a tablet.
const LOGO_RATIO = 0.4;
const LOGO_MAX = 180;
/** The fog behind the loader, so its words read over any artwork. */
const FOG = [`${brand[900]}00`, `${brand[900]}CC`] as const;

interface SplashProps {
  /** False while the app is still reading its saved session: the splash stays up. */
  ready?: boolean;
  onDone?: () => void;
}

function Splash({ ready = true, onDone }: Readonly<SplashProps>) {
  const { width, height } = useWindowDimensions();
  const source = useSplashSource();
  const { url, isVideo, focusY } = splashMediaFor({ width, height }, source.phone, source.fold);
  const reduceMotion = useReduceMotion();
  const [shownUrl, setShownUrl] = useState('');
  // Is what the splash is going to show on screen yet?
  const settled =
    source.failed || (source.answered && (url === '' || isVideo || shownUrl === url));
  const { gone, opacity } = useSplashGate({ ready, settled, isVideo, reduceMotion, onDone });
  const logoSize = Math.min(Math.round(Math.min(width, height) * LOGO_RATIO), LOGO_MAX);
  // The boot splash covers every screen for a beat; a screen reader hears
  // "Loading…" rather than silence or the half-mounted screen underneath.
  const region = useLoadingRegion();

  if (gone) return null;

  const adminLogo = source.brandLogo && source.answered && url === '';
  return (
    <Animated.View
      testID="splash-overlay"
      style={[styles.fill, { opacity }]}
      pointerEvents="none"
      {...region}
    >
      <StatusBar style="light" />
      {adminLogo ? (
        <AuthLogo size={logoSize} />
      ) : (
        <Image
          accessibilityIgnoresInvertColors
          testID="splash-launch-logo"
          source={source.launch}
          style={{ width: source.launchSize, height: source.launchSize, resizeMode: 'contain' }}
          fadeDuration={0}
        />
      )}
      {isVideo ? <SplashVideo url={url} /> : null}
      {!isVideo && url ? (
        <SplashImage
          url={url}
          focusY={focusY}
          reduceMotion={reduceMotion}
          onShown={() => setShownUrl(url)}
        />
      ) : null}
      {/* Not over the bare red: the first frame must match the OS splash. */}
      {settled ? <LinearGradient testID="splash-fog" colors={FOG} style={styles.fog} /> : null}
      <SplashLoader reduceMotion={reduceMotion} />
    </Animated.View>
  );
}

/**
 * The branded boot splash of the member app and the studio apps, from the first
 * frame the app draws until it is ready (mWeb twin: SplashScreen). It opens
 * exactly as the OS splash left off (the same red and mark), brings the
 * admin-managed art or video (useSplashSource) up over the whole screen
 * (its own one on an unfolded phone or tablet) and draws a live loader at the
 * foot. A splash that breaks never covers the app.
 */
export function SplashOverlay(props: Readonly<SplashProps>) {
  return (
    <SplashBoundary onFail={props.onDone}>
      <Splash {...props} />
    </SplashBoundary>
  );
}

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: light.brand,
  },
  fog: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '34%' },
});
