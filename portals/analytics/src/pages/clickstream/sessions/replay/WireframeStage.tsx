import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { Box, Typography } from '@mui/material';
import { alpha, useTheme } from '@mui/material/styles';
import { useTranslation } from '@duncit/app-settings';
import { wireframeAt, type WireComponent, type WireFrame } from './replay-data';

const WIDTH = 320;

/** The device's extent over the whole replay, so the drawing never rescales mid-session. */
export function wireExtent(frames: readonly WireFrame[]): { width: number; height: number } {
  let width = 0;
  let height = 0;
  for (const frame of frames) {
    for (const c of frame.components) {
      width = Math.max(width, c.x + c.w);
      height = Math.max(height, c.y + c.h);
    }
  }
  return { width: width || 1, height: height || 1 };
}

/** The top-most component under a point (in device units), the last drawn winning. */
export function componentAt(components: readonly WireComponent[], x: number, y: number): WireComponent | null {
  return [...components].reverse().find((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h) ?? null;
}

interface Props {
  frames: readonly WireFrame[];
  at: number;
  onInspect: (component: WireComponent | null) => void;
}

/** The app's screen as a wireframe at the player's time, with the finger when it was down. */
export default function WireframeStage({ frames, at, onInspect }: Readonly<Props>) {
  const { t } = useTranslation();
  const theme = useTheme();
  const ref = useRef<HTMLCanvasElement | null>(null);
  const extent = useMemo(() => wireExtent(frames), [frames]);
  const scale = WIDTH / extent.width;
  const height = Math.round(extent.height * scale);
  const frame = wireframeAt(frames, at);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, WIDTH, height);
    for (const c of frame?.components ?? []) {
      ctx.fillStyle = alpha(theme.palette.primary.main, 0.08);
      ctx.fillRect(c.x * scale, c.y * scale, c.w * scale, c.h * scale);
      ctx.strokeStyle = theme.palette.primary.main;
      ctx.strokeRect(c.x * scale, c.y * scale, c.w * scale, c.h * scale);
    }
    if (frame?.touch) {
      ctx.fillStyle = alpha(theme.palette.error.main, 0.6);
      ctx.beginPath();
      ctx.arc(frame.touch.x * scale, frame.touch.y * scale, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [frame, height, scale, theme]);
  const inspect = (event: MouseEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = box.width > 0 ? WIDTH / box.width : 1;
    const x = ((event.clientX - box.left) * ratio) / scale;
    const y = ((event.clientY - box.top) * ratio) / scale;
    onInspect(componentAt(frame?.components ?? [], x, y));
  };
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" data-testid="clickstream-wireframe-screen">
        {frame?.screen || t('analytics.clickstream.replay.noFrame')}
      </Typography>
      <Box role="img" aria-label={t('analytics.clickstream.replay.wireframeLabel')} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, width: 'fit-content', maxWidth: '100%', bgcolor: 'background.paper' }}>
        {/* Pointer shortcut to the inspector; the event list beside it gives the same by keyboard. */}
        <canvas
          ref={ref}
          width={WIDTH}
          height={height}
          onClick={inspect}
          data-testid="clickstream-wireframe"
          style={{ display: 'block', maxWidth: '100%', cursor: 'crosshair' }}
        />
      </Box>
    </Box>
  );
}
