import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { alpha } from '@mui/material/styles';
import { tokens } from '@duncit/theme';
import { TUTORIAL_LANGUAGE_LABEL_KEYS, TUTORIAL_LANGUAGES, type TutorialLanguageCode } from '@duncit/utils';
import { useTranslation } from '../i18n/useTranslation';

interface Props {
  /** The languages this video can be watched in. */
  languages: readonly TutorialLanguageCode[];
  current: TutorialLanguageCode;
  onChange: (language: TutorialLanguageCode) => void;
}

/**
 * The EN | Hindi switch: one tap changes the language and the video carries on at
 * the same moment. A language the video was not recorded in stays in view,
 * switched off, and says so.
 */
export default function LearningLanguageSwitch({ languages, current, onChange }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={current}
      onChange={(_, next: TutorialLanguageCode | null) => next && onChange(next)}
      aria-label={t('learning.player.language')}
      sx={{
        '& .MuiToggleButton-root': {
          color: 'common.white',
          borderColor: (theme) => alpha(theme.palette.common.white, tokens.state.ring),
          py: 0,
          px: 1,
          textTransform: 'none',
          '&.Mui-selected': { bgcolor: (theme) => alpha(theme.palette.common.white, tokens.state.ring), color: 'common.white' },
          '&.Mui-focusVisible': { outlineStyle: 'solid', outlineWidth: 2, outlineColor: 'common.white' },
          // Still hoverable when switched off, so its reason shows as a tooltip.
          '&.Mui-disabled': { color: (theme) => alpha(theme.palette.common.white, tokens.state.ring), pointerEvents: 'auto' },
        },
      }}
    >
      {TUTORIAL_LANGUAGES.map((code) => {
        const name = t(TUTORIAL_LANGUAGE_LABEL_KEYS[code]);
        const missing = !languages.includes(code);
        const label = missing ? t('learning.player.languageUnavailable', { vars: { language: name } }) : name;
        return (
          <ToggleButton key={code} value={code} disabled={missing} aria-label={label} title={label}>
            {t(`learning.player.languageShort.${code}`)}
          </ToggleButton>
        );
      })}
    </ToggleButtonGroup>
  );
}
