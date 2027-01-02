import { useState, type CSSProperties } from 'react';
import { Box } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import { motion } from '@duncit/auth-tokens';
import { rollingColumns, type RollingColumn } from '@duncit/utils';
import { EASE_STANDARD, REDUCED_MOTION } from '../../theme/motion';

const roll = keyframes({
  from: { transform: 'translateY(var(--roll-from))' },
  to: { transform: 'translateY(var(--roll-to))' },
});

/** 0 to 9, one per line, as CSS content: the strip a digit rolls along. */
const STRIP = `"${Array.from({ length: 10 }, (_, digit) => digit).join('\\A ')}"`;

/** A tenth of the strip is one line, whatever the type size. */
const line = (digit: number) => `${digit * -10}%`;

// Every glyph is drawn from CSS, so the figure is in the page's text only once.
const columnSx = {
  position: 'relative',
  overflow: 'hidden',
  '&::before': { content: 'attr(data-char)', whiteSpace: 'pre' },
  '&[data-digit]::before': { visibility: 'hidden' },
  '&[data-digit]::after': {
    content: STRIP,
    whiteSpace: 'pre',
    textAlign: 'center',
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    animation: `${roll} ${motion.slide}ms ${EASE_STANDARD} both`,
  },
} as const;

function Column({ column }: Readonly<{ column: RollingColumn }>) {
  const vars =
    column.to === null
      ? undefined
      : { '--roll-from': line(Number(column.from)), '--roll-to': line(column.to) };
  return (
    <Box
      component="span"
      data-char={column.char}
      data-digit={column.to ?? undefined}
      style={vars as CSSProperties | undefined}
      sx={columnSx}
    />
  );
}

/**
 * A figure whose digits roll into place, on first sight and on each change.
 * The real text is always there (hidden while the digits move), so layout and
 * screen readers never wait on it. Native twin: animations/RollingNumber.
 */
export default function RollingNumber({ value }: Readonly<{ value: string }>) {
  const [state, setState] = useState({ value, from: '', done: false });
  if (state.value !== value) setState({ value, from: state.value, done: false });
  return (
    <Box
      component="span"
      sx={{ position: 'relative', display: 'inline-block', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}
    >
      <Box component="span" sx={{ opacity: state.done ? 1 : 0, [REDUCED_MOTION]: { opacity: 1 } }}>
        {value}
      </Box>
      {!state.done && (
        <Box
          component="span"
          aria-hidden
          key={value}
          data-testid="rolling-digits"
          onAnimationEnd={() => setState((now) => ({ ...now, done: true }))}
          sx={{ position: 'absolute', top: 0, left: 0, display: 'flex', [REDUCED_MOTION]: { display: 'none' } }}
        >
          {rollingColumns(state.from, value).map((column) => (
            <Column key={column.key} column={column} />
          ))}
        </Box>
      )}
    </Box>
  );
}
