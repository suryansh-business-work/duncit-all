import { Box, keyframes } from '@mui/material';
import type { LoyaltyTeaserFace } from '@duncit/utils';
import { useFaceColors } from './useFaceColors';

const sweep = keyframes`
  0% { left: -90px; }
  58% { left: 100%; }
  100% { left: 100%; }
`;

const breathe = keyframes`
  0% { opacity: 0.2; }
  30% { opacity: 0.8; }
  58% { opacity: 0.2; }
  100% { opacity: 0.2; }
`;

/** A light sweep across the header and a border that breathes in the face's colour. */
export default function LoyaltyShine({ face }: Readonly<{ face: LoyaltyTeaserFace }>) {
  const { ink, tint } = useFaceColors(face);

  return (
    <>
      <Box
        component="span"
        aria-hidden
        data-testid="loyalty-sweep"
        sx={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: 90,
          pointerEvents: 'none',
          background: `linear-gradient(90deg, transparent, ${tint}, transparent)`,
          animation: `${sweep} 2400ms ease-in-out infinite`,
        }}
      />
      <Box
        component="span"
        aria-hidden
        data-testid="loyalty-glow"
        sx={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          borderRadius: 'inherit',
          border: `1.5px solid ${ink}`,
          animation: `${breathe} 2400ms ease-in-out infinite`,
        }}
      />
    </>
  );
}
