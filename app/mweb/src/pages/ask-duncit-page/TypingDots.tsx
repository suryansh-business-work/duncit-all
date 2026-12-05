import { Box } from '@mui/material';
import { hopSx } from './askMotion';

const DOTS = [0, 1, 2] as const;

/**
 * The assistant is working: three dots taking turns to hop, like a person
 * typing. Decorative only. The words beside them ("Thinking…", or the step
 * running) are what a screen reader announces.
 */
export default function TypingDots() {
  return (
    <Box aria-hidden="true" data-testid="ask-duncit-typing" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, minHeight: (theme) => theme.spacing(2) }}>
      {DOTS.map((index) => (
        <Box
          key={index}
          sx={[(theme) => ({ width: theme.spacing(0.75), height: theme.spacing(0.75), borderRadius: '50%', bgcolor: 'primary.main' }), hopSx(index)]}
        />
      ))}
    </Box>
  );
}
