import type { ReactNode } from 'react';
import { Slider, Stack, Typography } from '@mui/material';
import FullscreenRoundedIcon from '@mui/icons-material/FullscreenRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import VolumeOffRoundedIcon from '@mui/icons-material/VolumeOffRounded';
import VolumeUpRoundedIcon from '@mui/icons-material/VolumeUpRounded';
import { DuncitIconButton } from '@duncit/buttons';

import { useStoreT } from '../../../../i18n';
import { STORE_TOKENS as T } from '../../../../theme/tokens';
import { clock } from './source';

const BUTTON_SX = { width: 44, height: 44, color: T.onBrand } as const;

function BarButton({ label, onClick, children }: Readonly<{ label: string; onClick: () => void; children: ReactNode }>) {
  return (
    <DuncitIconButton aria-label={label} onClick={onClick} sx={BUTTON_SX}>
      {children}
    </DuncitIconButton>
  );
}

export interface PlayerState {
  playing: boolean;
  muted: boolean;
  time: number;
  duration: number;
}

interface PlayerBarProps extends PlayerState {
  onToggle: () => void;
  onSeek: (seconds: number) => void;
  onMute: () => void;
  onFullscreen: () => void;
}

/** The player's controls in one dark pill: play, the scrubber, the time, sound and full screen. */
export function PlayerBar({ playing, muted, time, duration, onToggle, onSeek, onMute, onFullscreen }: Readonly<PlayerBarProps>) {
  const { t } = useStoreT();
  const spoken = `${clock(time)} / ${clock(duration)}`;
  return (
    <Stack
      direction="row"
      sx={{ position: 'absolute', insetInline: { xs: '10px', md: '16px' }, bottom: { xs: '10px', md: '16px' }, alignItems: 'center', gap: '6px', px: '6px', bgcolor: T.navBar, color: T.onBrand, borderRadius: T.radius.pill }}
    >
      <BarButton label={t(playing ? 'ecommStore.video.pause' : 'ecommStore.video.play')} onClick={onToggle}>
        {playing ? <PauseRoundedIcon /> : <PlayArrowRoundedIcon />}
      </BarButton>
      <Slider
        size="small"
        min={0}
        max={duration || 1}
        step={0.1}
        value={time}
        onChange={(_event, next) => onSeek(next as number)}
        aria-label={t('ecommStore.video.seek')}
        getAriaValueText={() => spoken}
        sx={{ color: T.onBrand, flex: 1, minWidth: 0 }}
      />
      <Typography component="span" aria-hidden sx={{ fontSize: '0.875rem', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', px: '6px' }}>
        {spoken}
      </Typography>
      <BarButton label={t(muted ? 'ecommStore.video.unmute' : 'ecommStore.video.mute')} onClick={onMute}>
        {muted ? <VolumeOffRoundedIcon /> : <VolumeUpRoundedIcon />}
      </BarButton>
      <BarButton label={t('ecommStore.video.fullscreen')} onClick={onFullscreen}>
        <FullscreenRoundedIcon />
      </BarButton>
    </Stack>
  );
}
