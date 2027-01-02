import { useState } from 'react';
import { Box, Typography, keyframes, useMediaQuery } from '@mui/material';
import { brand, light, motion } from '@duncit/auth-tokens';
import { SPLASH_TIMING, splashMediaFor } from '@duncit/utils';
import { useBrandingAssets } from '../hooks/useBrandingAssets';
import SplashLoader from './splash/SplashLoader';
import { useSplashGate } from './splash/useSplashGate';

const logoIn = keyframes`
  0%   { transform: scale(0.85); opacity: 0; }
  100% { transform: scale(1);    opacity: 1; }
`;

const pushIn = keyframes`
  from { transform: scale(1); }
  to   { transform: scale(${SPLASH_TIMING.zoomTo}); }
`;

const fullBleedSx = {
  position: 'fixed',
  inset: 0,
  width: '100%',
  height: '100%',
  objectFit: 'cover',
} as const;

/** The fog behind the loader, so its words read over any artwork. */
const FOG = `linear-gradient(to bottom, ${brand[900]}00, ${brand[900]}CC)`;

const logoSx = {
  width: 'min(40vmin, 180px)',
  height: 'min(40vmin, 180px)',
  objectFit: 'contain',
  animation: `${logoIn} 600ms ease-out both`,
} as const;

/** The same white wordmark index.html paints before React is here. */
const wordmarkSx = { width: 150, filter: 'brightness(0) invert(1)' } as const;

interface MarkProps {
  loading: boolean;
  /** Art is on its way over the mark. */
  covered: boolean;
  appName: string;
  logoUrl: string;
}

/** What stands on the red: the wordmark while art is coming, else the admin logo or name. */
function SplashMark({ loading, covered, appName, logoUrl }: Readonly<MarkProps>) {
  if (loading || covered) {
    return <Box component="img" src="/duncit-wordmark.png" alt="" sx={wordmarkSx} />;
  }
  if (logoUrl) return <Box component="img" src={logoUrl} alt={appName} sx={logoSx} />;
  return (
    <Typography
      sx={{
        fontSize: 56,
        fontWeight: 600,
        color: light.onPrimary,
        animation: `${logoIn} 600ms ease-out both`,
      }}
    >
      {appName}
    </Typography>
  );
}

/**
 * Boot splash on the brand red, taking over from index.html's first frame. The
 * media comes from the admin Branding → mWeb accordion: a full-bleed splash image
 * or video (its own one on an unfolded phone, a tablet or any wide window),
 * otherwise the brand logo, with a live loader at the foot — the same thing
 * native's SplashOverlay shows (rule 27).
 */
export default function SplashScreen({ onDone }: Readonly<{ onDone: () => void }>) {
  const { loading, appName, logoUrl, splashUrl, splashType, splashFoldUrl, splashFoldType } =
    useBrandingAssets();
  const { url, isVideo, focusY } = splashMediaFor(
    { width: window.innerWidth, height: window.innerHeight },
    { url: splashUrl, type: splashType },
    { url: splashFoldUrl, type: splashFoldType },
  );
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [shownUrl, setShownUrl] = useState('');
  const [failedUrl, setFailedUrl] = useState('');
  const answered = url === '' || isVideo || shownUrl === url || failedUrl === url;
  const settled = !loading && answered;
  const leaving = useSplashGate({
    settled,
    isVideo,
    reduceMotion,
    onDone,
  });

  return (
    <Box
      data-testid="splash-screen"
      role="status"
      aria-label={`Loading ${appName}`}
      sx={{
        position: 'fixed',
        inset: 0,
        zIndex: (t) => t.zIndex.modal + 100,
        display: 'grid',
        placeItems: 'center',
        overflow: 'hidden',
        bgcolor: light.brand,
        opacity: leaving ? 0 : 1,
        transition: reduceMotion ? 'none' : `opacity ${motion.slide}ms`,
      }}
    >
      <SplashMark loading={loading} covered={url !== ''} appName={appName} logoUrl={logoUrl} />
      {isVideo && <Box component="video" src={url} autoPlay muted loop playsInline sx={fullBleedSx} />}
      {!isVideo && url !== '' && failedUrl !== url && (
        <Box
          component="img"
          src={url}
          alt={appName}
          // A splash that fails keeps the wordmark: not the app's broken-image picture.
          data-fallback="1"
          onLoad={() => setShownUrl(url)}
          onError={() => setFailedUrl(url)}
          sx={{
            ...fullBleedSx,
            objectPosition: `50% ${focusY}%`,
            opacity: shownUrl === url ? 1 : 0,
            transition: `opacity ${motion.fast}ms`,
            animation: reduceMotion
              ? 'none'
              : `${pushIn} ${SPLASH_TIMING.zoom}ms ease-out both`,
          }}
        />
      )}
      {/* Not over the bare red: the first frame must match index.html's. */}
      {settled && (
        <Box
          data-testid="splash-fog"
          sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '34%', background: FOG }}
        />
      )}
      <SplashLoader reduceMotion={reduceMotion} />
    </Box>
  );
}
