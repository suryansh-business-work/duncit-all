import type { KeyboardEvent, PointerEvent } from 'react';
import { Box, Typography } from '@mui/material';
import type { PlayerRef } from '@remotion/player';
import { useTranslation } from '@duncit/app-settings';
import { contentLength, type Timeline } from '../../../composition/timeline';
import { clock, preciseClock } from '../../../shared/format';
import { clamp } from '../edits';
import { usePlayback } from '../preview/usePlayback';
import { contentMsAt, type Seek } from '../preview/useSeek';
import { END_ROOM, RULER_HEIGHT, msToPx, pxToMs, tickSeconds } from './geometry';
import { arrowStep } from './keys';

interface Props {
  timeline: Timeline;
  player: PlayerRef | null;
  seek: Seek;
  zoom: number;
}

/** The time scale above the tracks. Pressing or dragging along it moves the playhead, and so do the arrow keys on it. */
export default function TimeRuler({ timeline, player, seek, zoom }: Readonly<Props>) {
  const { t } = useTranslation();
  const { frame } = usePlayback(player);
  const now = contentMsAt(timeline, frame);
  const length = contentLength(timeline);
  const step = tickSeconds(zoom);
  const ticks = Array.from({ length: Math.floor(length / 1000 / step) + 1 }, (_value, index) => index * step);

  const msAt = (event: PointerEvent<HTMLElement>): number => clamp(pxToMs(event.clientX - event.currentTarget.getBoundingClientRect().left, zoom), 0, length);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    seek.to(msAt(event));
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    // Only while the button is held: passing over it is not scrubbing.
    if (event.buttons === 1) seek.to(msAt(event));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const by = arrowStep(event);
    const ends: Record<string, number> = { Home: 0, End: length };
    const next = by === null ? ends[event.key] : clamp(now + by, 0, length);
    if (next === undefined) return;
    event.preventDefault();
    seek.to(next);
  };

  return (
    <Box
      role="slider"
      tabIndex={0}
      aria-label={t('simulatorEditor.timeline.playhead')}
      aria-valuemin={0}
      aria-valuemax={length}
      aria-valuenow={Math.round(now)}
      aria-valuetext={preciseClock(now)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
      data-testid="simulator-ruler"
      sx={{
        position: 'relative',
        height: RULER_HEIGHT,
        width: msToPx(length, zoom) + END_ROOM,
        cursor: 'pointer',
        touchAction: 'none',
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 },
      }}
    >
      {ticks.map((seconds) => (
        <Box key={seconds} aria-hidden sx={{ position: 'absolute', left: msToPx(seconds * 1000, zoom), top: 0, height: '100%', pl: 0.5, borderLeft: 1, borderColor: 'divider' }}>
          <Typography variant="caption" sx={{ color: 'text.secondary', userSelect: 'none' }}>
            {clock(seconds * 1000)}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/** The line through the tracks at the playhead. */
export function Playhead({ timeline, player, zoom, offsetPx }: Readonly<Omit<Props, 'seek'> & { offsetPx: number }>) {
  const { frame } = usePlayback(player);
  return (
    <Box
      aria-hidden
      data-testid="simulator-playhead"
      sx={{ position: 'absolute', top: 0, bottom: 0, left: offsetPx + msToPx(contentMsAt(timeline, frame), zoom), width: 2, bgcolor: 'error.main', pointerEvents: 'none', zIndex: 1 }}
    />
  );
}
