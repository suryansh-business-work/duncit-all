import { Box } from '@mui/material';
import { alpha } from '@mui/material/styles';

const FILL_SX = { position: 'absolute', inset: 0 } as const;

/** A foggy copy of the video's cover behind it, so a screen of another shape
 * shows no bare black bands. Native twin: TutorialBackdrop. */
export default function LearningBackdrop({ src }: Readonly<{ src: string }>) {
  return (
    <Box aria-hidden data-testid="learning-backdrop" sx={{ ...FILL_SX, overflow: 'hidden', pointerEvents: 'none' }}>
      {/* Scaled past the edges: a blur fades to nothing at its own border. */}
      <Box component="img" src={src} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(28px)', transform: 'scale(1.15)' }} />
      <Box sx={(theme) => ({ ...FILL_SX, bgcolor: alpha(theme.palette.common.black, 0.45) })} />
    </Box>
  );
}
