import { useState } from 'react';
import { Box, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import PublicIcon from '@mui/icons-material/Public';
import VideocamOffIcon from '@mui/icons-material/VideocamOff';
import { DuncitButton } from '@duncit/buttons';
import { canWatchVenueCameraAgain, isVenueLiveWaiting, VENUE_LIVE_PATH_KEY, VENUE_LIVE_STATUS_KEY } from '@duncit/utils';
import { useFloorCopy } from '../../common/copy';
import { useWatchedCamera } from './LiveCameraProvider';
import { frameMaxWidth, LivePicture } from './LivePicture';
import { radii } from '@duncit/auth-tokens';

/** One camera's live picture, or the one line on why there is none yet. Nothing is recorded. */
export default function LiveStage({ name, aspect: firstAspect }: Readonly<{ name: string; aspect: number }>) {
  const { t } = useFloorCopy();
  const { view, picture, again } = useWatchedCamera();
  const [aspect, setAspect] = useState(firstAspect);
  return (
    <Stack spacing={1.5} sx={{ alignItems: 'flex-start' }}>
      <Box
        role="group"
        aria-label={t('venueSmartCameras.live.picture', { vars: { name } })}
        sx={{ position: 'relative', width: '100%', maxWidth: frameMaxWidth(aspect), aspectRatio: String(aspect), bgcolor: 'action.hover', borderRadius: `${radii.xs}px`, overflow: 'hidden' }}
        data-testid="live-stage"
      >
        {view.path && picture ? <LivePicture src={picture} onAspect={setAspect} /> : null}
        {view.status === 'live' && view.path ? (
          <Chip size="small" color="success" icon={<PublicIcon />} label={t(VENUE_LIVE_PATH_KEY[view.path])} sx={{ position: 'absolute', top: 10, left: 10 }} data-testid="live-path" />
        ) : (
          <Stack spacing={1} sx={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', p: 3, textAlign: 'center' }}>
            {isVenueLiveWaiting(view.status) ? <CircularProgress size={28} aria-hidden /> : <VideocamOffIcon color="disabled" fontSize="large" />}
            <Typography role="status" variant="body2" data-testid="live-status">
              {t(VENUE_LIVE_STATUS_KEY[view.status])}
            </Typography>
          </Stack>
        )}
      </Box>
      {canWatchVenueCameraAgain(view.status) ? (
        <DuncitButton variant="outlined" onClick={again} data-testid="live-again">
          {t('venueSmartCameras.live.again')}
        </DuncitButton>
      ) : null}
    </Stack>
  );
}
