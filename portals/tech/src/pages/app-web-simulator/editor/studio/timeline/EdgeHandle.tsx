import type { KeyboardEvent } from 'react';
import { Box } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { preciseClock } from '../../../shared/format';
import { clamp, type Edge } from '../edits';
import { STEP_MS, BIG_STEP_MS } from './keys';
import { useDrag } from './useDrag';

interface Props {
  edge: Edge;
  /** The thing it belongs to, as it is called aloud. */
  name: string;
  atMs: number;
  range: { min: number; max: number };
  zoom: number;
  snap: (ms: number) => number;
  onPreview: (edge: Edge, ms: number | null) => void;
  onResize: (edge: Edge, ms: number) => void;
  testId: string;
}

const WIDTH = 8;

/**
 * One end of a block: a slider beside the block, not inside it, because a
 * control inside a button cannot be reached by a screen reader.
 */
export default function EdgeHandle({ edge, name, atMs, range, zoom, snap, onPreview, onResize, testId }: Readonly<Props>) {
  const { t } = useTranslation();
  const keep = (ms: number) => clamp(ms, range.min, range.max);
  const { previewMs, handlers } = useDrag({
    originMs: atMs,
    zoom,
    fit: (ms) => {
      const next = keep(snap(ms));
      onPreview(edge, next);
      return next;
    },
    onDrop: (ms) => onResize(edge, ms),
  });
  const done = (finish: () => void) => () => {
    finish();
    onPreview(edge, null);
  };
  const value = previewMs ?? atMs;

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.shiftKey ? BIG_STEP_MS : STEP_MS;
    const moves: Record<string, number> = { ArrowLeft: atMs - step, ArrowRight: atMs + step, Home: range.min, End: range.max };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onResize(edge, keep(next));
  };

  return (
    <Box
      role="slider"
      tabIndex={0}
      aria-label={edge === 'start' ? t('simulatorEditor.timeline.startOf', { vars: { name } }) : t('simulatorEditor.timeline.endOf', { vars: { name } })}
      aria-valuemin={range.min}
      aria-valuemax={range.max}
      aria-valuenow={value}
      aria-valuetext={preciseClock(value)}
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={done(handlers.onPointerUp)}
      onPointerCancel={done(handlers.onPointerCancel)}
      onKeyDown={onKeyDown}
      data-testid={`${testId}-${edge}`}
      sx={{
        position: 'absolute',
        top: 0,
        [edge === 'start' ? 'left' : 'right']: -WIDTH / 2,
        width: WIDTH,
        height: '100%',
        cursor: 'ew-resize',
        zIndex: 2,
        touchAction: 'none',
        borderRadius: 1,
        '&:hover, &:focus-visible': { bgcolor: 'primary.main' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'text.primary' },
      }}
    />
  );
}
