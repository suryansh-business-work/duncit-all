import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { TUTORIAL_CAPTION_LABEL_KEYS, type CaptionChoice } from '@duncit/utils';
import { useTranslation } from '../../i18n/useTranslation';
import { CAPTION_BACKGROUNDS, CAPTION_COLORS, CAPTION_POSITIONS, CAPTION_SIZES, type CaptionStyle } from '../learningStyle';
import type { LearningPlayerModel } from '../useLearningPlayer';
import SettingsOptionList from './SettingsOptionList';

const GROUPS = [
  ['size', CAPTION_SIZES],
  ['color', CAPTION_COLORS],
  ['background', CAPTION_BACKGROUNDS],
  ['position', CAPTION_POSITIONS],
] as const;

/** Subtitles: which track (or none), and how they look: size, colour, background and place. */
export default function SettingsCaptions({ m }: Readonly<{ m: LearningPlayerModel }>) {
  const { t } = useTranslation();
  const { available, choice } = m.captions;
  const style = m.prefs.captionStyle;
  const setStyle = (patch: Partial<CaptionStyle>) => m.update({ captionStyle: { ...style, ...patch } });
  return (
    <Stack>
      <SettingsOptionList
        label={t('learning.player.captions')}
        onSelect={(id) => m.chooseCaptions(id as CaptionChoice)}
        options={(['off', ...available] as CaptionChoice[]).map((id) => ({ id, label: t(TUTORIAL_CAPTION_LABEL_KEYS[id]), selected: id === choice }))}
      />
      {available.length === 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary', px: 2 }}>
          {t('learning.player.captionsNone')}
        </Typography>
      )}
      <Stack spacing={1.5} sx={{ p: 2 }}>
        {GROUPS.map(([group, values]) => (
          <Stack key={group} spacing={0.5}>
            <Typography variant="caption" sx={{ color: 'text.secondary' }} id={`caption-style-${group}`}>
              {t(`learning.player.captionStyleLabel.${group}`)}
            </Typography>
            <ToggleButtonGroup
              exclusive
              size="small"
              value={style[group]}
              onChange={(_, next: string | null) => next && setStyle({ [group]: next })}
              aria-labelledby={`caption-style-${group}`}
              sx={{ flexWrap: 'wrap' }}
            >
              {values.map((value) => (
                <ToggleButton key={value} value={value}>
                  {t(`learning.player.captionStyle.${group}.${value}`)}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}
