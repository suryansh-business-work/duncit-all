import { useRef, type PointerEvent, type ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import { clampToFrame, type VenueFramePoint } from '@duncit/utils';

interface Props {
  /** What a screen reader hears for the board: what to drag and where. */
  label: string;
  /** The words on the empty board: the picture itself stays on the phone. */
  placeholder: string;
  /** Called while dragging (done false) and once on release (done true), in fractions of the picture. */
  onDraw: (from: VenueFramePoint, to: VenueFramePoint, done: boolean) => void;
  testId: string;
  /** The drawing on top, in the picture's own 0..1 coordinates. */
  children: ReactNode;
}

/**
 * A stand-in for the camera picture (the picture never leaves the phone): a
 * 16:9 board to drag on with a mouse, pen or finger. Points are fractions of
 * the board, as the server stores lines and zones. The typed fields beside it
 * do the same from the keyboard.
 */
export default function FrameBoard({ label, placeholder, onDraw, testId, children }: Readonly<Props>) {
  const start = useRef<VenueFramePoint | null>(null);
  const at = (event: PointerEvent<HTMLDivElement>): VenueFramePoint => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: clampToFrame((event.clientX - box.left) / box.width), y: clampToFrame((event.clientY - box.top) / box.height) };
  };
  const down = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    start.current = at(event);
  };
  const move = (event: PointerEvent<HTMLDivElement>, done: boolean) => {
    if (!start.current) return;
    onDraw(start.current, at(event), done);
    if (done) start.current = null;
  };
  return (
    <Box
      role="img"
      aria-label={label}
      onPointerDown={down}
      onPointerMove={(event) => move(event, false)}
      onPointerUp={(event) => move(event, true)}
      sx={{ position: 'relative', aspectRatio: '16 / 9', width: '100%', maxWidth: 640, bgcolor: 'action.hover', border: 1, borderColor: 'divider', borderRadius: 1, touchAction: 'none', cursor: 'crosshair', userSelect: 'none' }}
      data-testid={testId}
    >
      <Typography variant="body2" sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'text.secondary', px: 2, textAlign: 'center', pointerEvents: 'none' }}>
        {placeholder}
      </Typography>
      <Box component="svg" viewBox="0 0 1 1" preserveAspectRatio="none" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} aria-hidden>
        {children}
      </Box>
    </Box>
  );
}
