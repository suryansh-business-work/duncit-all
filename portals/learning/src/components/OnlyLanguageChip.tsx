import { Chip } from '@mui/material';
import { useTranslation } from '@duncit/shell';
import type { LearningLanguage } from '../lib/types';

/** Says a video exists in one language only; nothing for one that has both. */
export default function OnlyLanguageChip({ language }: Readonly<{ language: LearningLanguage | null | undefined }>) {
  const { t } = useTranslation();
  if (!language) return null;
  return <Chip size="small" variant="outlined" sx={{ alignSelf: 'flex-start' }} label={t(language === 'hi' ? 'learning.video.onlyHi' : 'learning.video.onlyEn')} />;
}
