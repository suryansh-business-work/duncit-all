import { useRef, useState, type PointerEvent } from 'react';
import { Box, Typography } from '@mui/material';
import { colorThemes, light, radii } from '@duncit/auth-tokens';
import { isScratchDone, SCRATCH_CELLS, SCRATCH_COLUMNS, scratchCellAt } from '@duncit/utils';

const FOIL = [light.soft, light.border, light.soft, colorThemes.violet.accent.light];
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
        borderRadius: `${radii.lg}px`,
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
          <Typography component="span" sx={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: 2 }}>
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
                  bgcolor: FOIL[cell % FOIL.length],
                  // A hairline of overlap, so no code shows between two tiles.
                  boxShadow: `0 0 0 0.5px ${FOIL[cell % FOIL.length]}`,
                  visibility: scratched.current.has(cell) ? 'hidden' : 'visible',
                }}
              />
            ))}
          </Box>
          {count === 0 && (
            <Box sx={{ ...CENTRE_SX, px: 1, textAlign: 'center' }}>
              <Typography component="span" variant="body2" sx={{ fontWeight: 700 }}>
                {label}
              </Typography>
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
