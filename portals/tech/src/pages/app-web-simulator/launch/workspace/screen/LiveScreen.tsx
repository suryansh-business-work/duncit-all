import { useId, type RefObject } from 'react';
import { Box, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import type { Viewport } from '../live/input';
import type { Picture } from '../live/useFrames';
import type { WorkspaceSession } from '../queries';
import SafeArea from './SafeArea';
import { ZOOM_SCALE } from './labels';

interface Props {
  session: WorkspaceSession;
  viewport: Viewport;
  picture: Picture;
  /** What fills the screen when it is asked to. */
  stageRef: RefObject<HTMLDivElement | null>;
  zoom: string;
  framed: boolean;
  safeArea: boolean;
  /** Whether the person's hand works on it now. */
  handOn: boolean;
  guarded: boolean;
}

/** How wide the picture is drawn: fitted to the panel and the window, or a share of the page's own size. */
function widthOf(zoom: string, { width, height }: Viewport): string | number {
  const scale = ZOOM_SCALE[zoom];
  return scale ? width * scale : `min(100%, ${Math.round((70 * width) / height)}vh)`;
}

/** The session's own screen. Frames are drawn by the painter; the hand is attached to the canvas. */
export default function LiveScreen({ session, viewport, picture, stageRef, zoom, framed, safeArea, handOn, guarded }: Readonly<Props>) {
  const { t } = useTranslation();
  const helpId = useId();
  const showing = session.live && picture.drawn && guarded;
  return (
    <Box ref={stageRef} data-testid="simulator-stage" sx={{ overflow: 'auto', display: 'grid', justifyItems: 'center', bgcolor: 'action.hover', borderRadius: 1, p: 1.5 }}>
      <Box
        data-testid="simulator-frame"
        data-framed={framed}
        sx={{
          position: 'relative',
          width: widthOf(zoom, viewport),
          aspectRatio: `${viewport.width} / ${viewport.height}`,
          bgcolor: 'common.black',
          overflow: 'hidden',
          ...(framed && session.frame !== 'NONE' ? { outline: 8, outlineColor: 'text.primary', borderRadius: 4 } : {}),
        }}
      >
        <Box
          component="canvas"
          ref={picture.canvasRef}
          tabIndex={handOn ? 0 : -1}
          // eslint-disable-next-line jsx-a11y/no-interactive-element-to-noninteractive-role -- it passes keys and pointer on to the page it shows, which is what an application region is
          role="application"
          aria-label={t('simulator.workspace.picture', { vars: { application: session.application_name, device: session.device_name } })}
          aria-describedby={helpId}
          data-testid="simulator-canvas"
          sx={{
            display: 'block',
            width: '100%',
            height: '100%',
            opacity: showing ? 1 : 0,
            cursor: handOn ? 'default' : 'not-allowed',
            touchAction: handOn ? 'none' : 'auto',
            '&:focus-visible': { outline: 3, outlineStyle: 'solid', outlineColor: 'primary.main', outlineOffset: -3 },
          }}
        />
        {safeArea && <SafeArea deviceId={session.device_id} viewport={viewport} />}
        {!showing && (
          <Typography variant="body2" role="status" sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', p: 2, color: 'common.white' }}>
            {session.live ? t('simulator.workspace.noPicture') : t('simulator.workspace.noPictureEnded')}
          </Typography>
        )}
      </Box>
      <Typography id={helpId} variant="caption" sx={{ color: 'text.secondary', pt: 0.5, textAlign: 'center' }}>
        {t('simulator.workspace.pictureHelp')}
      </Typography>
    </Box>
  );
}
