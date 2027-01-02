import { useRef, useState, type PointerEvent } from 'react';
import { Box, Typography } from '@mui/material';
import { light, spacing } from '@duncit/auth-tokens';
import {
  isScratchDone,
  SCRATCH_CELLS,
  SCRATCH_COLUMNS,
  SCRATCH_FOIL,
  SCRATCH_ROWS,
  scratchCellAt,
} from '@duncit/utils';

const FOIL = `linear-gradient(90deg, ${SCRATCH_FOIL.colors.map((colour, i) => `${colour} ${SCRATCH_FOIL.stops[i] * 100}%`).join(', ')})`;

/** Each tile shows its own slice of one gradient, so the foil reads as a single sheet. */
const tileSx = (cell: number) => ({
  backgroundImage: FOIL,
  backgroundSize: `${SCRATCH_COLUMNS * 100}% ${SCRATCH_ROWS * 100}%`,
  backgroundPosition: `${((cell % SCRATCH_COLUMNS) / (SCRATCH_COLUMNS - 1)) * 100}% ${(Math.floor(cell / SCRATCH_COLUMNS) / (SCRATCH_ROWS - 1)) * 100}%`,
});
const CELLS = Array.from({ length: SCRATCH_CELLS }, (_, cell) => cell);
const CENTRE_SX = { position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' } as const;

interface Props {
  /** Absent before purchase: the foil is then only a picture of the back. */
  code?: string;
  /** What the untouched foil says. */
  label: string;
  revealed: boolean;
  onReveal: () => void;
}

/** The silver foil over the redeem code — drag across it to take it off. Native
 * twin: GiftCardScratch. Keyboard and screen-reader users have the card's
 * "Reveal code" button instead. */
export default function GiftCardScratch({ code, label, revealed, onReveal }: Readonly<Props>) {
  const scratched = useRef(new Set<number>());
  const [count, setCount] = useState(0);

  const scrape = (event: PointerEvent<HTMLDivElement>) => {
    if (!code || revealed) return;
    const box = event.currentTarget.getBoundingClientRect();
    const cell = scratchCellAt(event.clientX - box.left, event.clientY - box.top, box.width, box.height);
    if (cell === null || scratched.current.has(cell)) return;
    scratched.current.add(cell);
    setCount(scratched.current.size);
    if (isScratchDone(scratched.current.size)) onReveal();
  };

  return (
    <Box
      data-testid="gift-card-scratch"
      role="presentation"
      aria-live="polite"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture?.(event.pointerId);
        scrape(event);
      }}
      onPointerMove={(event) => {
        if (event.buttons > 0) scrape(event);
      }}
      // A scratch is not a tap on the card: it must not turn it over.
      onClick={(event) => event.stopPropagation()}
      sx={{
        position: 'relative',
        minHeight: 48,
        borderRadius: `${spacing.md}px`,
        overflow: 'hidden',
        bgcolor: light.surface,
        color: light.ink,
        touchAction: code && !revealed ? 'none' : 'auto',
        cursor: code && !revealed ? 'grab' : 'default',
        userSelect: revealed ? 'text' : 'none',
      }}
    >
      {code && (
        <Box data-testid="gift-card-scratch-code" aria-hidden={!revealed} sx={CENTRE_SX}>
          <Typography component="span" sx={{ fontWeight: 700, fontSize: 19, letterSpacing: 2 }}>
            {code}
          </Typography>
        </Box>
      )}
      {!revealed && (
        <>
          <Box
            data-testid="gift-card-foil"
            aria-hidden
            sx={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${SCRATCH_COLUMNS}, 1fr)` }}
          >
            {CELLS.map((cell) => (
              <Box
                key={cell}
                sx={{
                  ...tileSx(cell),
                  // A hairline of overlap, so no code shows between two tiles.
                  mr: '-0.5px',
                  mb: '-0.5px',
                  visibility: scratched.current.has(cell) ? 'hidden' : 'visible',
                }}
              />
            ))}
          </Box>
          {count === 0 && (
            <Box sx={{ ...CENTRE_SX, px: 1, textAlign: 'center' }}>
              <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 700, color: SCRATCH_FOIL.ink }}>
                {label}
              </Typography>
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
