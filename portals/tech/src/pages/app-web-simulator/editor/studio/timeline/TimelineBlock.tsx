import { useCallback, useState, type KeyboardEvent } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import type { Edge } from '../edits';
import EdgeHandle from './EdgeHandle';
import { LANE_HEIGHT, MIN_BLOCK_PX, msToPx } from './geometry';
import { arrowStep } from './keys';
import type { Tone, TrackBlock } from './tracks';
import { useDrag } from './useDrag';

export interface BlockActions {
  onSelect: (block: TrackBlock) => void;
  onMove: (block: TrackBlock, ms: number) => void;
  onNudge: (block: TrackBlock, byMs: number) => void;
  onResize: (block: TrackBlock, edge: Edge, ms: number) => void;
  rangeOf: (block: TrackBlock, edge: Edge) => { min: number; max: number };
  snap: (block: TrackBlock, ms: number) => number;
}

interface Props {
  block: TrackBlock;
  tone: Tone;
  zoom: number;
  selected: boolean;
  /** The sentence that says how the keys work. */
  hintId: string;
  actions: BlockActions;
}

/**
 * One thing on the timeline: a button that selects it and is dragged to move
 * it, with a handle at each end. The arrow keys do both without a pointer.
 */
export default function TimelineBlock({ block, tone, zoom, selected, hintId, actions }: Readonly<Props>) {
  const { start_ms, end_ms, selection, lane, text, label } = block;
  const testId = `simulator-block-${selection.kind}-${selection.id}`;
  const [pulled, setPulled] = useState<{ edge: Edge; ms: number } | null>(null);
  const { previewMs, handlers } = useDrag({
    originMs: start_ms,
    zoom,
    fit: (ms) => Math.max(0, actions.snap(block, ms)),
    onDrop: (ms) => actions.onMove(block, ms),
  });
  const onPreview = useCallback((edge: Edge, ms: number | null) => setPulled(ms === null ? null : { edge, ms }), []);

  const start = pulled?.edge === 'start' ? pulled.ms : start_ms;
  const end = pulled?.edge === 'end' ? pulled.ms : end_ms;

  const onKeyDown = (event: KeyboardEvent) => {
    const step = arrowStep(event);
    if (step === null) return;
    event.preventDefault();
    actions.onNudge(block, step);
  };

  const handleOf = (edge: Edge) => (
    <EdgeHandle
      edge={edge}
      name={label}
      atMs={edge === 'start' ? start_ms : end_ms}
      range={actions.rangeOf(block, edge)}
      zoom={zoom}
      snap={(ms) => actions.snap(block, ms)}
      onPreview={onPreview}
      onResize={(at, ms) => actions.onResize(block, at, ms)}
      testId={testId}
    />
  );

  return (
    <Box
      sx={{
        position: 'absolute',
        left: msToPx(previewMs ?? start, zoom),
        top: lane * LANE_HEIGHT + 3,
        width: Math.max(MIN_BLOCK_PX, msToPx(end - start, zoom)),
        height: LANE_HEIGHT - 6,
        zIndex: previewMs === null ? 'auto' : 3,
      }}
    >
      <ButtonBase
        onClick={() => actions.onSelect(block)}
        onFocus={() => actions.onSelect(block)}
        onKeyDown={onKeyDown}
        onPointerDown={handlers.onPointerDown}
        onPointerMove={handlers.onPointerMove}
        onPointerUp={handlers.onPointerUp}
        onPointerCancel={handlers.onPointerCancel}
        aria-pressed={selected}
        aria-label={label}
        aria-describedby={hintId}
        data-testid={testId}
        data-own-arrows
        sx={{
          width: '100%',
          height: '100%',
          px: 0.75,
          justifyContent: 'flex-start',
          overflow: 'hidden',
          borderRadius: 1,
          bgcolor: tone.bg,
          color: tone.fg,
          touchAction: 'none',
          outline: selected ? '2px solid' : 'none',
          outlineColor: 'text.primary',
          outlineOffset: 1,
          '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
        }}
      >
        <Typography variant="caption" noWrap sx={{ fontWeight: 600 }}>
          {text}
        </Typography>
      </ButtonBase>
      {selection.kind !== 'marker' && (
        <>
          {handleOf('start')}
          {handleOf('end')}
        </>
      )}
    </Box>
  );
}
