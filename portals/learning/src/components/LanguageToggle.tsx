import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { LEARNING_LANGUAGES, type LearningLanguage } from '../lib/types';

/** EN | HI: which recording the lists and the player use. Remembered by the caller. */
export default function LanguageToggle({ value, onChange }: Readonly<{ value: LearningLanguage; onChange: (language: LearningLanguage) => void }>) {
  const { t } = useTranslation();
  return (
    <ToggleButtonGroup
      exclusive
      size="small"
      value={value}
      aria-label={t('learning.language.label')}
      onChange={(_event, next: LearningLanguage | null) => next && onChange(next)}
    >
      {LEARNING_LANGUAGES.map((language) => (
        <ToggleButton key={language} value={language} aria-label={t(`learning.language.${language}`)}>
          {language.toUpperCase()}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
