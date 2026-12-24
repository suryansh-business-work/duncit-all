import { Box, Slider, Typography } from '@mui/material';
import { alpha } from '@mui/material/styles';
import VolumeDownIcon from '@mui/icons-material/VolumeDown';
import VolumeOffIcon from '@mui/icons-material/VolumeOff';
import VolumeUpIcon from '@mui/icons-material/VolumeUp';
import { tokens } from '@duncit/theme';
import { MAX_VOLUME } from './learningAudio';
import LearningIconButton from './LearningIconButton';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  /** 0..3 (300 %). */
  volume: number;
  muted: boolean;
  onVolume: (volume: number) => void;
  onToggleMute: () => void;
}

/** The speaker that matches the loudness. */
function volumeIcon(silent: boolean, volume: number) {
  if (silent) return VolumeOffIcon;
  return volume < 0.5 ? VolumeDownIcon : VolumeUpIcon;
}

/** Mute, and a volume slider that opens beside it and goes to 300 % (past 100 % it turns amber). */
export default function LearningVolume({ volume, muted, onVolume, onToggleMute }: Readonly<Props>) {
  const { t } = useTranslation();
  const silent = muted || volume === 0;
  const boosted = volume > 1;
  const percent = Math.round(volume * 100);
  const Icon = volumeIcon(silent, volume);
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        '& .volume-slider': { width: 0, opacity: 0, overflow: 'hidden', transition: (theme) => theme.transitions.create(['width', 'opacity'], { duration: tokens.motion.base }) },
        '&:hover .volume-slider, &:focus-within .volume-slider': { width: (theme) => theme.spacing(11), opacity: 1, overflow: 'visible', mx: 1 },
      }}
    >
      <LearningIconButton label={t(silent ? 'learning.player.unmute' : 'learning.player.mute')} onClick={onToggleMute} pressed={silent}>
        <Icon />
      </LearningIconButton>
      <Box className="volume-slider" sx={{ display: { xs: 'none', sm: 'block' } }}>
        <Slider
          size="small"
          min={0}
          max={MAX_VOLUME * 100}
          step={5}
          value={silent ? 0 : percent}
          onChange={(_, value) => onVolume(Number(value) / 100)}
          aria-label={t('learning.player.volume')}
          getAriaValueText={(value) => t('learning.player.volumeValue', { vars: { percent: value } })}
          marks={[{ value: 100 }]}
          sx={{ color: boosted ? 'warning.light' : 'common.white', '& .MuiSlider-mark': { bgcolor: (theme) => alpha(theme.palette.common.white, tokens.shadow.scrim.dark) } }}
        />
      </Box>
      {boosted && !silent && (
        <Typography variant="caption" sx={{ color: 'warning.light' }} aria-hidden>
          {percent}%
        </Typography>
      )}
    </Box>
  );
}
