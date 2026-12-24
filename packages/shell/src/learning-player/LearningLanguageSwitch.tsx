import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { tokens } from '@duncit/theme';
import { TUTORIAL_LANGUAGE_LABEL_KEYS, type TutorialLanguageCode } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  languages: readonly TutorialLanguageCode[];
  current: TutorialLanguageCode;
  onChange: (language: TutorialLanguageCode) => void;
}

/** The English | Hindi switch: one tap changes the language and the video carries on at the same moment. */
export default function LearningLanguageSwitch({ languages, current, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={current}
      onChange={(_, next: TutorialLanguageCode | null) => next && onChange(next)}
      aria-label={t('learning.player.language')}
      sx={{ '& .MuiToggleButton-root': { color: 'common.white', borderColor: (theme) => alpha(theme.palette.common.white, tokens.state.ring), py: 0, px: 1, '&.Mui-selected': { bgcolor: (theme) => alpha(theme.palette.common.white, tokens.state.ring), color: 'common.white' }, '&.Mui-focusVisible': { outlineStyle: 'solid', outlineWidth: 2, outlineColor: 'common.white' } } }}
    >
      {languages.map((code) => (
        <ToggleButton key={code} value={code} aria-label={t(TUTORIAL_LANGUAGE_LABEL_KEYS[code])}>
          {t(`learning.player.languageShort.${code}`)}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
