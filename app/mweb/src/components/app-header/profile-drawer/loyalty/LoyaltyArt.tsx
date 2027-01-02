import type { CSSProperties } from 'react';
import { Box, keyframes } from '@mui/material';
import CardGiftcardIcon from '@mui/icons-material/CardGiftcard';
import GroupIcon from '@mui/icons-material/Group';
import MonetizationOnIcon from '@mui/icons-material/MonetizationOn';
import type { LoyaltyTeaserFace } from '@duncit/utils';
import { RADIUS } from '../../../../theme';
import { useFaceColors } from './useFaceColors';

const FACE_ICONS: Record<LoyaltyTeaserFace, typeof GroupIcon> = {
  coins: MonetizationOnIcon,
  friend: GroupIcon,
  gift: CardGiftcardIcon,
};

const flip = keyframes`
  0% { transform: perspective(400px) rotateY(90deg) scale(1); }
  75% { transform: perspective(400px) rotateY(0deg) scale(1.14); }
  100% { transform: perspective(400px) rotateY(0deg) scale(1); }
`;

const leap = keyframes`
  0% { opacity: 0; transform: translate(0, 0); }
  20% { opacity: 1; }
  100% { opacity: 0; transform: translate(var(--coin-x), -28px); }
`;

const COINS = [
  { x: -14, delay: 0 },
  { x: 12, delay: 260 },
  { x: -2, delay: 520 },
];

/** The Loyalty card's tile: it flips over to each new face with a small pop. */
export default function LoyaltyArt({ face, moving }: Readonly<{ face: LoyaltyTeaserFace; moving: boolean }>) {
  const { ink, tint } = useFaceColors(face);
  const Icon = FACE_ICONS[face];

  return (
    <Box
      // A new face is a new element, so the flip plays again.
      key={face}
      component="span"
      aria-hidden
      data-testid={`loyalty-art-${face}`}
      sx={{
        position: 'relative',
        width: 40,
        height: 40,
        flexShrink: 0,
        borderRadius: `${RADIUS.tooltip}px`,
        display: 'grid',
        placeItems: 'center',
        color: ink,
        bgcolor: tint,
        animation: moving ? `${flip} 440ms ease-out` : 'none',
        '& svg': { fontSize: 22 },
      }}
    >
      <Icon />
      {moving && face === 'coins'
        ? COINS.map(({ x, delay }) => (
            <Box
              key={delay}
              component="span"
              data-testid="loyalty-coin"
              style={{ '--coin-x': `${x}px` } as CSSProperties}
              sx={{
                position: 'absolute',
                width: 7,
                height: 7,
                borderRadius: '50%',
                bgcolor: ink,
                opacity: 0,
                animation: `${leap} 1100ms ease-out ${delay}ms`,
              }}
            />
          ))
        : null}
    </Box>
  );
}
