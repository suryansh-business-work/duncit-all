import { useEffect, useState } from 'react';
import { Box } from '@mui/material';

/** The files a mask cannot read (no CORS), so they are not asked for twice. */
const unmaskable = new Set<string>();

/** Whether a mask may read this file; true until the browser says otherwise. */
function useMaskable(src: string): boolean {
  const [failed, setFailed] = useState(() => unmaskable.has(src));
  useEffect(() => {
    setFailed(unmaskable.has(src));
    // A mask is fetched in CORS mode and fails silently, so ask the same way.
    const probe = new Image();
    probe.crossOrigin = 'anonymous';
    probe.onerror = () => {
      unmaskable.add(src);
      setFailed(true);
    };
    probe.src = src;
    return () => {
      probe.onerror = null;
    };
  }, [src]);
  return !failed;
}

/**
 * A one-colour line icon painted in the text colour around it, so it follows the
 * theme. Native twin: the `tintColor` on the same pictures.
 */
export default function TintedPicture({ src, width, height }: Readonly<{ src: string; width: number; height: number }>) {
  const maskable = useMaskable(src);
  if (!maskable) {
    return <Box component="img" src={src} alt="" sx={{ width, height, objectFit: 'contain', flex: '0 0 auto' }} />;
  }
  const mask = [`url("${src.replaceAll('"', '%22')}")`, 'center / contain no-repeat'].join(' ');
  return (
    <Box
      component="span"
      aria-hidden
      data-testid="tinted-picture"
      data-src={src}
      // `background-color: currentColor` is what takes the theme's colour.
      style={{ width, height, mask, WebkitMask: mask, backgroundColor: 'currentColor' }}
      sx={{ display: 'inline-block', flex: '0 0 auto' }}
    />
  );
}
