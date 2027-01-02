import { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { resolveIconSource } from '@duncit/fallback-icons';
import { mergeSx } from '@duncit/ui';
import { imageSourceUrl } from '@duncit/utils';

import { STORE_FALLBACK_ICONS } from '../fallback-icons';
import { isPetArt } from '../lib/petArt';
import { withMotion } from '../theme/motion';
import { STORE_TOKENS as T } from '../theme/tokens';

interface StoreImageProps {
  src: string;
  alt: string;
  /** Intrinsic size: reserves the box before the bytes arrive, so nothing shifts. */
  width: number;
  height: number;
  /** Above-the-fold images load at once; everything else waits for the viewport. */
  eager?: boolean;
  className?: string;
  sx?: SxProps<Theme>;
}

/** A quiet block breathing in the picture's place until its bytes arrive. */
const PENDING_SX = {
  bgcolor: T.border,
  borderRadius: `${T.radius.panel}px`,
  opacity: 0.6,
  ...withMotion({ '@keyframes picturePending': { '50%': { opacity: 0.25 } }, animation: 'picturePending 1.4s ease-in-out infinite' }),
} as const;

/**
 * A pet picture breathes a little. It grows from its feet and never past its
 * own box, so no ear or face is ever cut off.
 */
const BREATHING_SX = withMotion({
  '@keyframes petBreathing': { '0%, 100%': { transform: 'scale(0.975)' }, '50%': { transform: 'scale(1)' } },
  animation: 'petBreathing 5s ease-in-out infinite',
  transformOrigin: '50% 100%',
});

/**
 * A catalogue image: resized by the CDN to the width it paints at, lazy by
 * default, and swapped for the bundled placeholder when the URL is blank or
 * fails to load. The whole picture always shows: a box of another shape leaves
 * room beside it, never cuts it. One still on its way once the page runs is
 * drawn as a placeholder, then fades in; a server-rendered page has the plain
 * picture, so it shows with no script at all.
 */
export function StoreImage({ src, alt, width, height, eager = false, className, sx }: Readonly<StoreImageProps>) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  const { source } = resolveIconSource(
    imageSourceUrl(src, width * 2),
    STORE_FALLBACK_ICONS.placeholder,
    failedSrc === src,
  );
  useEffect(() => {
    setPending(image.current?.complete === false);
  }, [source]);
  return (
    <Box
      component="img"
      ref={image}
      data-pending={pending || undefined}
      className={className}
      src={source}
      alt={alt}
      width={width}
      height={height}
      loading={eager ? 'eager' : 'lazy'}
      fetchPriority={eager ? 'high' : 'auto'}
      decoding="async"
      onLoad={() => setPending(false)}
      onError={() => {
        setPending(false);
        setFailedSrc(src);
      }}
      data-lively={isPetArt(src) || undefined}
      sx={mergeSx(mergeSx(
        { display: 'block', width: '100%', height: 'auto', aspectRatio: `${width} / ${height}`, objectFit: 'contain', transition: 'opacity 260ms ease', ...(isPetArt(src) ? BREATHING_SX : {}) },
        sx,
      ), pending ? PENDING_SX : {})}
    />
  );
}
