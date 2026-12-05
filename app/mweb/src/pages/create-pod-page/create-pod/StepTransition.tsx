import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { stepInBack, stepInForward } from './motion';

interface Props {
  /** The step on screen; a new value replays the slide. */
  step: number;
  /** The host moved forward (slides in from the right) or back (from the left). */
  forward: boolean;
  children: ReactNode;
}

/** The step's content sliding in from the side the host is heading. Keyed by
 * the step, so each arrival plays it once; reduced motion makes it instant
 * (theme CssBaseline). Native twin: motion.tsx StepTransition. */
export default function StepTransition({ step, forward, children }: Readonly<Props>) {
  return (
    <Box
      key={step}
      data-testid="create-pod-step-transition"
      data-direction={forward ? 'forward' : 'back'}
      sx={(theme) => ({ animation: `${forward ? stepInForward : stepInBack} ${theme.transitions.duration.complex}ms ease-out` })}
    >
      {children}
    </Box>
  );
}
