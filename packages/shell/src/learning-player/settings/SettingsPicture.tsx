import { Button, Stack, Slider, Typography } from '@mui/material';
import FlipIcon from '@mui/icons-material/Flip';
import RotateRightIcon from '@mui/icons-material/RotateRight';
import { useTranslation } from '../../i18n/useTranslation';
import { DEFAULT_PICTURE, nextRotation, PICTURE_LIMITS, type PictureSettings } from '../learningStyle';

interface Props {
  picture: PictureSettings;
  onChange: (picture: PictureSettings) => void;
}

const SLIDERS = ['brightness', 'contrast', 'saturation', 'zoom'] as const;

/** Picture: brightness, contrast, saturation, zoom, flip and turn. These start fresh on every video. */
export default function SettingsPicture({ picture, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={1} sx={{ p: 2 }}>
      {SLIDERS.map((name) => (
        <Stack key={name}>
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            {t(`learning.player.picture.${name}`)}: {picture[name]}%
          </Typography>
          <Slider
            size="small"
            min={PICTURE_LIMITS[name].min}
            max={PICTURE_LIMITS[name].max}
            step={5}
            value={picture[name]}
            onChange={(_, value) => onChange({ ...picture, [name]: Number(value) })}
            aria-label={t(`learning.player.picture.${name}`)}
          />
        </Stack>
      ))}
      <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
        <Button size="small" variant={picture.flipH ? 'contained' : 'outlined'} startIcon={<FlipIcon />} aria-pressed={picture.flipH} onClick={() => onChange({ ...picture, flipH: !picture.flipH })}>
          {t('learning.player.picture.flipH')}
        </Button>
        <Button size="small" variant={picture.flipV ? 'contained' : 'outlined'} startIcon={<FlipIcon sx={{ transform: 'rotate(90deg)' }} />} aria-pressed={picture.flipV} onClick={() => onChange({ ...picture, flipV: !picture.flipV })}>
          {t('learning.player.picture.flipV')}
        </Button>
        <Button size="small" variant="outlined" startIcon={<RotateRightIcon />} onClick={() => onChange({ ...picture, rotate: nextRotation(picture.rotate) })}>
          {t('learning.player.picture.rotate', { vars: { degrees: picture.rotate } })}
        </Button>
        <Button size="small" onClick={() => onChange(DEFAULT_PICTURE)}>
          {t('learning.player.picture.reset')}
        </Button>
      </Stack>
    </Stack>
  );
}
