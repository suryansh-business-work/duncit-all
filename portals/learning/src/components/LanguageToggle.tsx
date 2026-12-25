import { useId } from 'react';
import { Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import { LEARNING_LANGUAGES, type LearningLanguage } from '../lib/types';

/** "Video language" EN | HI: which recording the lists and the player use. Remembered by the caller. */
export default function LanguageToggle({ value, onChange }: Readonly<{ value: LearningLanguage; onChange: (language: LearningLanguage) => void }>) {
  const { t } = useTranslation();
  const labelId = useId();
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Typography id={labelId} variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
        {t('learning.language.label')}
      </Typography>
      <ToggleButtonGroup exclusive size="small" value={value} aria-labelledby={labelId} onChange={(_event, next: LearningLanguage | null) => next && onChange(next)}>
        {LEARNING_LANGUAGES.map((language) => (
          <ToggleButton key={language} value={language} aria-label={t(`learning.language.${language}`)}>
            {language.toUpperCase()}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </Stack>
  );
}
