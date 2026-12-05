import { Box, Stack, Typography } from '@mui/material';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import { DuncitButton } from '@duncit/buttons';
import { createLogger, fireAndForget } from '@duncit/logs';
import { useFullscreen, useWakeLock } from '@duncit/shell';
import { defineDemo } from '../../types';

const LOGGER = createLogger('portal');

export interface ScreenControlsMock {
  /** What the wall screen shows. */
  board: string;
  /** Leave the screen awake while the demo is open, as a TV board does. */
  keepAwake: boolean;
}

export const SCREEN_CONTROLS_MOCK: ScreenControlsMock = { board: 'Real-Time Users · Office TV', keepAwake: true };

function KeepAwake() {
  useWakeLock();
  return null;
}

/** A wall-screen board: one press fills the screen, Esc leaves and the button follows. */
export function ScreenControlsDemo({ board, keepAwake }: Readonly<ScreenControlsMock>) {
  const fullscreen = useFullscreen();
  return (
    <Stack spacing={1.5} sx={{ maxWidth: 480 }}>
      {keepAwake && <KeepAwake />}
      <Box sx={{ p: 2, border: 1, borderColor: 'divider', borderRadius: 1 }}>
        <Typography variant="subtitle2">{board}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          {fullscreen.on ? 'Full screen. Press Esc or the button to leave.' : 'In its window.'}
        </Typography>
      </Box>
      {fullscreen.supported ? (
        <DuncitButton
          variant="outlined"
          startIcon={fullscreen.on ? <FullscreenExitIcon /> : <FullscreenIcon />}
          onClick={() => fireAndForget(fullscreen.toggle(), LOGGER, 'docs-demos', 'fullscreen')}
        >
          {fullscreen.on ? 'Exit full screen' : 'Full screen'}
        </DuncitButton>
      ) : (
        <Typography variant="body2">This browser has no Fullscreen API, so the button is hidden.</Typography>
      )}
    </Stack>
  );
}

export const screenControlsDemo = defineDemo<ScreenControlsMock>({
  id: 'screen-controls',
  title: 'A wall screen fills the display and stays awake',
  note:
    'useFullscreen and useWakeLock, used by the kitchen TV and the Admin console’s Real-Time Users TV screen. Press Full screen, then Esc: the button follows the browser. Set keepAwake to false and the screen may dim again.',
  mock: SCREEN_CONTROLS_MOCK,
  render: (mock) => <ScreenControlsDemo {...mock} />,
});
