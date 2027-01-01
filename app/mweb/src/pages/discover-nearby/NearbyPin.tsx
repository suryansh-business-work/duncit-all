import { useEffect, useState } from 'react';
import { Box, ButtonBase, Typography, alpha, keyframes } from '@mui/material';

const pulse = keyframes`
  from { transform: scale(1); opacity: 0.55; }
  to { transform: scale(2.6); opacity: 0; }
`;
const popIn = keyframes`
  from { transform: translate(-50%, -50%) scale(0.2); opacity: 0; }
  to { transform: translate(-50%, -50%) scale(1); opacity: 1; }
`;

/** Each pin pops in a beat after the one before it, capped so a full map is in within a second. */
const STAGGER_MS = 30;
const MAX_DELAY_MS = 900;
const DOT = 18;

interface Props {
  x: number;
  y: number;
  /** How many pods are on at this place; above one, the count rides on the dot. */
  count: number;
  label: string;
  index: number;
  selected: boolean;
  onOpen: () => void;
  /** Keeps a tap on the pin out of the map's own gestures, which would swallow it. */
  shield: (element: HTMLElement) => void;
}

/**
 * A pod pin: a dot in the theme accent with a slow pulse ring, so the map
 * reads as live without moving much. A real button — Tab reaches it, Enter
 * opens the drawer, and its label says what is there. Motion stops for
 * prefers-reduced-motion.
 */
export default function NearbyPin({ x, y, count, label, index, selected, onOpen, shield }: Readonly<Props>) {
  const [button, setButton] = useState<HTMLButtonElement | null>(null);
  // A shielded element stops its events there, before React's own listeners: the click is listened for on it.
  useEffect(() => {
    if (!button) return;
    shield(button);
    button.addEventListener('click', onOpen);
    return () => button.removeEventListener('click', onOpen);
  }, [button, shield, onOpen]);

  return (
    <ButtonBase
      ref={setButton}
      aria-label={label}
      aria-pressed={selected}
      data-testid="nearby-pin"
      sx={(theme) => ({
        position: 'absolute',
        left: x,
        top: y,
        transform: 'translate(-50%, -50%)',
        width: 44,
        height: 44,
        borderRadius: '50%',
        zIndex: selected ? 2 : 1,
        animation: `${popIn} 320ms ease-out ${Math.min(index * STAGGER_MS, MAX_DELAY_MS)}ms both`,
        '&:focus-visible': { outline: `3px solid ${theme.palette.primary.main}`, outlineOffset: 2 },
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
      })}
    >
      <Box
        aria-hidden
        sx={(theme) => ({
          position: 'absolute',
          width: DOT,
          height: DOT,
          borderRadius: '50%',
          bgcolor: alpha(theme.palette.primary.main, 0.5),
          animation: `${pulse} 2.4s ease-out ${(index % 6) * 0.4}s infinite`,
          '@media (prefers-reduced-motion: reduce)': { animation: 'none', opacity: 0 },
        })}
      />
      <Box
        aria-hidden
        sx={(theme) => ({
          position: 'relative',
          minWidth: count > 1 ? 26 : DOT,
          height: count > 1 ? 26 : DOT,
          px: count > 1 ? 0.5 : 0,
          borderRadius: 999,
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          border: `2px solid ${theme.palette.background.paper}`,
          boxShadow: selected ? theme.shadows[6] : theme.shadows[2],
          transform: selected ? 'scale(1.25)' : 'none',
          transition: theme.transitions.create(['transform', 'box-shadow'], { duration: theme.transitions.duration.short }),
        })}
      >
        {count > 1 && (
          <Typography component="span" variant="caption" sx={{ fontWeight: 700, lineHeight: 1 }}>
            {count}
          </Typography>
        )}
      </Box>
    </ButtonBase>
  );
}

/** The "you are here" mark: a ring in the text colour, not the accent, so it never reads as a pod. */
export function YouAreHere({ x, y, label }: Readonly<{ x: number; y: number; label: string }>) {
  return (
    <Box
      role="img"
      aria-label={label}
      data-testid="nearby-you"
      sx={(theme) => ({
        position: 'absolute',
        left: x,
        top: y,
        transform: 'translate(-50%, -50%)',
        width: 16,
        height: 16,
        borderRadius: '50%',
        bgcolor: 'background.paper',
        border: `4px solid ${theme.palette.text.primary}`,
        boxShadow: theme.shadows[3],
        pointerEvents: 'none',
      })}
    />
  );
}
