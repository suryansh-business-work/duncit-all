import { alpha, type Theme } from '@mui/material/styles';
import { groupColor, lookOf } from '../lib/kinds';
import { EXIT_KEYS } from '../lib/labels';
import { optionsOf, type LiveState, type StepConfig, type StepData } from './graph';

/** The colours of the canvas, off the live theme so light and dark both read right. */

export const stepColor = (theme: Theme, kind: string): string => groupColor(theme, lookOf(kind).group);

/** A card's fill: its group's hue, faint enough for the theme's own text to keep its contrast. */
export function cardFill(theme: Theme, color: string): string {
  const strength = theme.palette.mode === 'dark' ? 0.16 : 0.08;
  const [from, to] = [alpha(color, strength), alpha(color, strength / 3)];
  return `linear-gradient(160deg,${from},${to}),${theme.palette.background.paper}`;
}

const STATUS_COLOR: Readonly<Record<string, 'info' | 'warning' | 'success' | 'error'>> = { RUNNING: 'info', WAITING: 'warning', SUCCEEDED: 'success', FAILED: 'error', INTERRUPTED: 'error' };

/** The ring around a card while a run is shown. Null: it has not run. */
export function liveColor(theme: Theme, live: LiveState | null): string | null {
  const name = live ? STATUS_COLOR[live.status] : undefined;
  return name ? theme.palette[name].main : null;
}

export function borderColor(theme: Theme, data: StepData, selected: boolean): string {
  if (selected) return theme.palette.primary.main;
  const live = liveColor(theme, data.live);
  if (live) return live;
  if (data.issues.some((issue) => issue.level === 'ERROR')) return theme.palette.error.main;
  return alpha(stepColor(theme, data.kind), 0.55);
}

/** An exit's words: an option's own label, or the exit's copy. */
export function exitLabel(exit: string, config: StepConfig, t: (key: string) => string): string {
  const option = optionsOf(config.options).find((row) => row.key === exit);
  if (option) return option.label || option.key;
  const key = EXIT_KEYS[exit];
  return key ? t(key) : exit;
}

/** An arrow's colour says why it is taken: going on, a choice, or trouble. */
export function edgeColor(theme: Theme, exit: string): string {
  if (exit === 'error' || exit === 'rejected' || exit === 'fail') return theme.palette.error.main;
  if (exit === 'next' || exit === 'done') return theme.palette.text.secondary;
  return theme.palette.secondary.main;
}

/** A dashed arrow is the way only trouble or nothing takes. */
export const isOptional = (exit: string): boolean => exit === 'error' || exit === 'empty' || exit === 'rejected';
