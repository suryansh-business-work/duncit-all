import { useEffect, useRef, useState, type MouseEvent, type TouchEvent } from 'react';
import { Box } from '@mui/material';
import { SEEK_LONG_SEC } from './learningCommands';
import { doubleTapAction, FLASH_MS, isDoubleTap, isScroll, TAP_WINDOW_MS, tapZone, type TapMemory, type TapZone } from './learningTap';
import LearningTapFlash, { type FlashKind } from './LearningTapFlash';

interface Props {
  playing: boolean;
  onToggle: () => void;
  onSeekBy: (seconds: number) => void;
  onFullscreen: () => void;
  /** A tap or click woke the controls. */
  onWake: () => void;
}

const zoneOf = (event: { currentTarget: HTMLElement }, x: number): TapZone => {
  const rect = event.currentTarget.getBoundingClientRect();
  return tapZone(x - rect.left, rect.width);
};

/**
 * Everything a pointer can do on the picture itself (the controls sit above it,
 * so a press on a button never reaches it). A click plays or pauses at once and
 * a double click goes full screen. A finger waits a moment for a second tap:
 * double tap an edge to skip ten seconds, the middle for full screen.
 */
export default function LearningTapLayer({ playing, onToggle, onSeekBy, onFullscreen, onWake }: Readonly<Props>) {
  const [flash, setFlash] = useState<{ id: number; kind: FlashKind } | null>(null);
  const memory = useRef<TapMemory | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPending = () => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = null;
  };
  useEffect(
    () => () => {
      cancelPending();
      if (flashTimer.current) clearTimeout(flashTimer.current);
    },
    [],
  );

  const show = (kind: FlashKind) => {
    setFlash((was) => ({ id: (was?.id ?? 0) + 1, kind }));
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), FLASH_MS);
  };
  const toggle = () => {
    show(playing ? 'pause' : 'play');
    onToggle();
  };

  const onClick = (event: MouseEvent<HTMLElement>) => {
    onWake();
    // detail counts the clicks of one run: the second is a double click.
    if (event.detail >= 3) return;
    if (event.detail === 2) {
      // The first click already toggled; the second puts it back and goes full screen.
      onToggle();
      show('fullscreen');
      onFullscreen();
      return;
    }
    toggle();
  };

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const touch = event.changedTouches[0];
    const from = touchStart.current;
    touchStart.current = null;
    if (!touch || (from && isScroll(from, { x: touch.clientX, y: touch.clientY }))) return;
    // A tap is handled here; the click the browser would add after it is suppressed.
    event.preventDefault();
    onWake();
    const zone = zoneOf(event, touch.clientX);
    const now = Date.now();
    if (!isDoubleTap(memory.current, now, zone)) {
      memory.current = { at: now, zone };
      if (pending.current) {
        // A tap in another third is a tap of its own: the earlier one still counts.
        cancelPending();
        toggle();
      }
      pending.current = setTimeout(() => {
        pending.current = null;
        toggle();
      }, TAP_WINDOW_MS);
      return;
    }
    cancelPending();
    const action = doubleTapAction(zone);
    show(action);
    if (action === 'fullscreen') {
      memory.current = null;
      onFullscreen();
      return;
    }
    // Further taps in a row keep skipping.
    memory.current = { at: now, zone };
    onSeekBy(action === 'back' ? -SEEK_LONG_SEC : SEEK_LONG_SEC);
  };

  return (
    <Box
      // A pointer shortcut only: the keyboard has the play button and the frame's keys, so this layer is not a control of its own.
      role="presentation"
      data-testid="learning-tap-layer"
      onClick={onClick}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      sx={{ position: 'absolute', inset: 0, touchAction: 'manipulation', cursor: 'pointer' }}
    >
      {flash && <LearningTapFlash key={flash.id} kind={flash.kind} />}
    </Box>
  );
}
