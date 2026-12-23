import { useState } from 'react';
import { Button, Menu, MenuItem, Slider, Stack, Tooltip, Typography } from '@mui/material';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import PauseIcon from '@mui/icons-material/Pause';
import SkipNextIcon from '@mui/icons-material/SkipNext';
import ClosedCaptionIcon from '@mui/icons-material/ClosedCaption';
import ClosedCaptionDisabledIcon from '@mui/icons-material/ClosedCaptionDisabled';
import TranslateIcon from '@mui/icons-material/Translate';
import SpeedIcon from '@mui/icons-material/Speed';
import { DuncitIconButton } from '@duncit/buttons';
import { formatTutorialDuration, PLAYBACK_RATES } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';

/** A one-button switch (subtitles, audio language): its label names what is on now. */
export interface LearningSwitch {
  label: string;
  on: boolean;
  onSwitch: () => void;
}

interface Props {
  playing: boolean;
  position: number;
  duration: number;
  onToggle: () => void;
  onSeek: (seconds: number) => void;
  /** Absent on the last video. */
  onNext?: () => void;
  rate: number;
  onRate: (rate: number) => void;
  /** Absent when the video is heard in one language only. */
  audio: LearningSwitch | null;
  /** Absent when the video has no subtitles yet. */
  captions: LearningSwitch | null;
}

/** The player's controls: play / pause, the seek bar, Next, audio language, subtitles and speed. */
export default function LearningControls({ playing, position, duration, onToggle, onSeek, onNext, rate, onRate, audio, captions }: Readonly<Props>) {
  const { t } = useTranslation();
  const [speedAnchor, setSpeedAnchor] = useState<HTMLElement | null>(null);
  const timeText = (seconds: number) =>
    t('mweb.tutorials.seekValue', { vars: { position: formatTutorialDuration(seconds), duration: formatTutorialDuration(duration) } });
  const playLabel = t(playing ? 'mweb.tutorials.pause' : 'mweb.tutorials.play');
  const speedLabel = t('mweb.tutorials.speedState', { vars: { rate } });
  const nextLabel = t('mweb.tutorials.nextVideo');
  // Before the length is known the bar has nothing to seek in, but still needs a range.
  const max = duration || 1;

  return (
    <Stack spacing={0.5}>
      <Slider
        size="small"
        min={0}
        max={max}
        value={Math.min(position, max)}
        disabled={duration <= 0}
        onChange={(_, value) => onSeek(Number(value))}
        aria-label={t('mweb.tutorials.seekLabel')}
        getAriaValueText={timeText}
      />
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Tooltip title={playLabel}>
          <DuncitIconButton onClick={onToggle} aria-label={playLabel}>
            {playing ? <PauseIcon /> : <PlayArrowIcon />}
          </DuncitIconButton>
        </Tooltip>
        <Tooltip title={nextLabel}>
          <span>
            <DuncitIconButton onClick={onNext} disabled={!onNext} aria-label={nextLabel}>
              <SkipNextIcon />
            </DuncitIconButton>
          </span>
        </Tooltip>
        <Typography variant="caption" sx={{ color: 'text.secondary', flex: 1 }}>
          {timeText(position)}
        </Typography>
        {audio && (
          <Button size="small" variant="text" startIcon={<TranslateIcon />} onClick={audio.onSwitch}>
            {audio.label}
          </Button>
        )}
        {captions && (
          <Tooltip title={captions.label}>
            <DuncitIconButton onClick={captions.onSwitch} aria-label={captions.label} aria-pressed={captions.on}>
              {captions.on ? <ClosedCaptionIcon /> : <ClosedCaptionDisabledIcon />}
            </DuncitIconButton>
          </Tooltip>
        )}
        <Button
          size="small"
          variant="text"
          startIcon={<SpeedIcon />}
          onClick={(event) => setSpeedAnchor(event.currentTarget)}
          aria-label={speedLabel}
          aria-haspopup="menu"
          aria-expanded={speedAnchor !== null}
        >
          {t('mweb.tutorials.speedValue', { vars: { rate } })}
        </Button>
        <Menu anchorEl={speedAnchor} open={speedAnchor !== null} onClose={() => setSpeedAnchor(null)}>
          {PLAYBACK_RATES.map((option) => (
            <MenuItem
              key={option}
              selected={option === rate}
              onClick={() => {
                onRate(option);
                setSpeedAnchor(null);
              }}
            >
              {t('mweb.tutorials.speedValue', { vars: { rate: option } })}
            </MenuItem>
          ))}
        </Menu>
      </Stack>
    </Stack>
  );
}
