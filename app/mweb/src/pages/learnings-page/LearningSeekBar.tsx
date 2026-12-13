import type { CSSProperties } from 'react';
import { Slider, Stack, Typography } from '@mui/material';
import { TUTORIAL_SEEK_STEP, formatTutorialDuration } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';

interface Props {
  id: string;
  position: number;
  duration: number;
  /** How much of the video is loaded around the playhead, 0..1 (bufferedFraction). */
  buffered: number;
  onSeek: (seconds: number) => void;
}

/** Where the video is, draggable and keyboard-steppable, with the loaded part and the time beside it. Native twin: TutorialSeekBar. */
export default function LearningSeekBar({ id, position, duration, buffered, onSeek }: Readonly<Props>) {
  const { t } = useTranslation();
  const at = formatTutorialDuration(position);
  const total = formatTutorialDuration(duration);
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
      <Slider
        size="small"
        min={0}
        max={Math.max(1, Math.floor(duration))}
        step={1}
        shiftStep={TUTORIAL_SEEK_STEP}
        value={Math.min(Math.floor(position), Math.max(1, Math.floor(duration)))}
        disabled={duration <= 0}
        onChange={(_event, value) => onSeek(Array.isArray(value) ? value[0] : value)}
        aria-label={t('mweb.tutorials.seekLabel')}
        getAriaValueText={() => t('mweb.tutorials.seekValue', { vars: { position: at, duration: total } })}
        data-testid={`learning-seek-${id}`}
        // A variable, not a style per value: the loaded part moves several times a second.
        style={{ '--learning-loaded': `${buffered * 100}%` } as CSSProperties}
        sx={{
          flex: 1,
          color: 'common.white',
          py: 1,
          '& .MuiSlider-rail': { opacity: 0.35 },
          // The loaded part, under the see-through rail and the solid played part.
          '&::before': { content: '""', position: 'absolute', left: 0, top: '50%', transform: 'translateY(-50%)', height: 2, borderRadius: 1, width: 'var(--learning-loaded)', bgcolor: 'common.white', opacity: 0.45 },
          '& .MuiSlider-thumb': { width: 12, height: 12 },
        }}
      />
      <Typography variant="caption" data-testid={`learning-time-${id}`} sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
        {at} / {total}
      </Typography>
    </Stack>
  );
}
