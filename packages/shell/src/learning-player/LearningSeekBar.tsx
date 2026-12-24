import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Box, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { tokens } from '@duncit/theme';
import { activeChapterIndex, formatTutorialDuration } from '@duncit/utils';
import { fractionOfBar, seekBarKeyTarget, type LoopPoints } from './learningTime';
import { overPicture } from './learningStyles';
import type { LearningChapter } from './types';

interface Props {
  position: number;
  duration: number;
  /** The end of the loaded stretch the playhead is in, in seconds. */
  buffered: number;
  chapters: readonly LearningChapter[];
  loop: LoopPoints;
  onSeek: (seconds: number) => void;
  /** The bar's name for screen readers. */
  label: string;
  /** "1:23 of 5:00", for the screen reader's value. */
  valueText: (seconds: number) => string;
}

/** An arrow key moves the bar by this many seconds. */
const KEY_STEP_SEC = 5;

/** The bar glides between the playhead's updates (they come ~4 times a second); a drag follows the pointer at once. */
const glide = (drag: number | null, property = 'width') => (drag === null ? `${property} ${tokens.motion.slow}ms linear` : 'none');

const percent = (seconds: number, duration: number) => `${duration > 0 ? Math.min(100, Math.max(0, (seconds / duration) * 100)) : 0}%`;

/**
 * The seek bar: played, loaded, chapter gaps, the A–B loop, and a time (with
 * its chapter's name) over the point the pointer is on. A drag shows where it
 * would land and seeks once, on release; the keys seek at once.
 */
export default function LearningSeekBar({ position, duration, buffered, chapters, loop, onSeek, label, valueText }: Readonly<Props>) {
  const bar = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const shown = drag ?? position;
  const known = duration > 0;
  const secondsAt = (clientX: number) => fractionOfBar(clientX, bar.current?.getBoundingClientRect() ?? { left: 0, width: 0 }) * duration;

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!known) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDrag(secondsAt(event.clientX));
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!known) return;
    const at = secondsAt(event.clientX);
    setHover(at);
    if (drag !== null) setDrag(at);
  };
  const onPointerUp = (event: PointerEvent<HTMLElement>) => {
    if (drag === null) return;
    setDrag(null);
    onSeek(secondsAt(event.clientX));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const target = known ? seekBarKeyTarget(event.key, position, duration, KEY_STEP_SEC) : null;
    if (target === null) return;
    event.preventDefault();
    event.stopPropagation();
    onSeek(target);
  };

  const chapter = hover === null ? -1 : activeChapterIndex(chapters, hover);
  return (
    <Box
      ref={bar}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={known ? Math.floor(duration) : 0}
      aria-valuenow={Math.floor(shown)}
      aria-valuetext={valueText(shown)}
      aria-disabled={!known}
      data-testid="learning-seekbar"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setDrag(null)}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKeyDown}
      sx={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        height: (theme) => theme.spacing(2.5),
        cursor: known ? 'pointer' : 'default',
        touchAction: 'none',
        '&:focus-visible': { outlineStyle: 'solid', outlineWidth: 2, outlineColor: 'common.white', outlineOffset: 2 },
        '&:hover .track, &:focus-visible .track': { height: (theme) => theme.spacing(0.75) },
      }}
    >
      <Box
        className="track"
        sx={{
          position: 'relative',
          width: 1,
          height: (theme) => theme.spacing(0.5),
          borderRadius: 1,
          bgcolor: (theme) => alpha(theme.palette.common.white, tokens.state.ring),
          transition: (theme) => theme.transitions.create('height', { duration: tokens.motion.fast }),
        }}
      >
        <Box sx={{ position: 'absolute', inset: 0, width: percent(buffered, duration), bgcolor: (theme) => alpha(theme.palette.common.white, tokens.shadow.scrim.dark), borderRadius: 'inherit' }} />
        {loop.a !== null && (
          <Box
            data-testid="learning-loop-range"
            sx={{ position: 'absolute', top: 0, bottom: 0, left: percent(loop.a, duration), width: loop.b === null ? (theme) => theme.spacing(0.5) : percent(loop.b - loop.a, duration), bgcolor: 'warning.main' }}
          />
        )}
        <Box sx={{ position: 'absolute', inset: 0, width: percent(shown, duration), bgcolor: 'primary.main', borderRadius: 'inherit', transition: glide(drag) }} />
        {chapters.filter((item) => item.start_sec > 0).map((item) => (
          <Box key={`${item.start_sec}-${item.title}`} data-testid="learning-chapter-tick" sx={{ position: 'absolute', top: 0, bottom: 0, left: percent(item.start_sec, duration), width: (theme) => theme.spacing(0.25), bgcolor: 'common.black' }} />
        ))}
        <Box
          sx={{ position: 'absolute', top: '50%', left: percent(shown, duration), width: (theme) => theme.spacing(1.5), height: (theme) => theme.spacing(1.5), borderRadius: '50%', bgcolor: 'primary.main', transform: 'translate(-50%, -50%)', transition: glide(drag, 'left') }}
        />
      </Box>
      {hover !== null && (
        <Box data-testid="learning-seek-hover" sx={[overPicture, { position: 'absolute', bottom: '100%', left: percent(hover, duration), transform: 'translateX(-50%)', pointerEvents: 'none', textAlign: 'center', whiteSpace: 'nowrap' }]}>
          {chapter >= 0 && <Typography variant="caption" component="div">{(chapters[chapter] as LearningChapter).title}</Typography>}
          <Typography variant="caption" component="div">{formatTutorialDuration(hover)}</Typography>
        </Box>
      )}
    </Box>
  );
}
