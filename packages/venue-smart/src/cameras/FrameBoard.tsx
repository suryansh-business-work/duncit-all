import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import type { VenueCameraKind } from '@duncit/gql-types';
import { clampToFrame, isVenueNetworkCameraKind, VENUE_LIVE_STATUS_KEY, type VenueFramePoint } from '@duncit/utils';
import { useFloorCopy } from '../common/copy';
import { useWatchedCamera } from './live/LiveCameraProvider';
import { CCTV_ASPECT, frameMaxWidth, LivePicture, PHONE_ASPECT } from './live/LivePicture';
import { radii } from '@duncit/auth-tokens';

interface Props {
  /** What a screen reader hears for the board: what to drag and where. */
  label: string;
  /** The camera being watched: its live picture is what is drawn on. */
  kind: VenueCameraKind;
  /** Called while dragging (done false) and once on release (done true), in fractions of the picture. */
  onDraw: (from: VenueFramePoint, to: VenueFramePoint, done: boolean) => void;
  testId: string;
  /** The drawing on top, in the picture's own 0..1 coordinates. */
  children: ReactNode;
}

/**
 * The camera's live picture as a board to drag on with a mouse, pen or finger.
 * Points are fractions of the picture, as the server stores lines and zones.
 * Without a picture it says why, and can still be drawn on. The typed fields
 * beside it do the same from the keyboard.
 */
export default function FrameBoard({ label, kind, onDraw, testId, children }: Readonly<Props>) {
  const { t } = useFloorCopy();
  const { view, picture } = useWatchedCamera();
  const [aspect, setAspect] = useState(isVenueNetworkCameraKind(kind) ? CCTV_ASPECT : PHONE_ASPECT);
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
      sx={{ position: 'relative', aspectRatio: String(aspect), width: '100%', maxWidth: frameMaxWidth(aspect), bgcolor: 'action.hover', border: 1, borderColor: 'divider', borderRadius: `${radii.xs}px`, touchAction: 'none', cursor: 'crosshair', userSelect: 'none' }}
      data-testid={testId}
    >
      {picture ? (
        <LivePicture src={picture} onAspect={setAspect} />
      ) : (
        <Typography variant="body2" sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'text.secondary', px: 2, textAlign: 'center', pointerEvents: 'none' }}>
          {t(VENUE_LIVE_STATUS_KEY[view.status])}
        </Typography>
      )}
      <Box component="svg" viewBox="0 0 1 1" preserveAspectRatio="none" sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} aria-hidden>
        {children}
      </Box>
    </Box>
  );
}
