import { Box } from '@mui/material';

const FILL_SX = { position: 'absolute', inset: 0, width: '100%', height: '100%' } as const;

interface Props {
  src: string;
  /** What the picture shows; empty when the card around it already says. */
  alt?: string;
  testId?: string;
}

/**
 * A picture shown whole, never cut: over a soft copy of itself, so one that is
 * not the box's shape has no bare bands. Fills its parent, which sets the shape
 * and is `position: relative` with hidden overflow. Native twin: WholePicture.
 */
export default function WholePicture({ src, alt = '', testId }: Readonly<Props>) {
  return (
    <>
      <Box
        component="img"
        src={src}
        alt=""
        aria-hidden
        loading="lazy"
        decoding="async"
        sx={{ ...FILL_SX, objectFit: 'cover', filter: 'blur(16px)', transform: 'scale(1.15)' }}
      />
      <Box
        component="img"
        src={src}
        alt={alt}
        data-testid={testId}
        loading="lazy"
        decoding="async"
        sx={{ ...FILL_SX, objectFit: 'contain' }}
      />
    </>
  );
}
