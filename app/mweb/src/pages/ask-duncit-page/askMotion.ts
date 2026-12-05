import { keyframes } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { REDUCED_MOTION } from '../../components/brandGradient';

/**
 * How Ask Duncit moves: a bubble or an approval card rises into place from the
 * side it belongs to, and the assistant's typing dots bounce while it works.
 * Durations and easing come from the theme. Everything stops for anyone who
 * asked for less motion (WCAG 2.3.3).
 */

const rise = keyframes`
  from { opacity: 0; transform: translateY(12%) scale(0.97); }
  to { opacity: 1; transform: none; }
`;

const hop = keyframes`
  0%, 80%, 100% { transform: translateY(0); opacity: 0.4; }
  40% { transform: translateY(-50%); opacity: 1; }
`;

/** A bubble rising in from its sender's corner, once, when it first appears. */
export const riseInSx = (mine: boolean) => (theme: Theme) => ({
  transformOrigin: mine ? 'bottom right' : 'bottom left',
  animation: `${rise} ${theme.transitions.duration.standard}ms ${theme.transitions.easing.easeOut} both`,
  [REDUCED_MOTION]: { animation: 'none' },
});

/** One of the three typing dots; each starts a beat after the one before it. */
export const hopSx = (index: number) => (theme: Theme) => ({
  animation: `${hop} ${theme.transitions.duration.complex * 3}ms ${theme.transitions.easing.easeInOut} ${theme.transitions.duration.shortest * index}ms infinite`,
  [REDUCED_MOTION]: { animation: 'none', opacity: 1 },
});
