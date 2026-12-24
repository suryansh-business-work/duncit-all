import type { Control } from 'react-hook-form';
import { MenuItem, Stack, Typography } from '@mui/material';
import { RhfTextField } from '@duncit/forms';
import { useTranslation } from '@duncit/shell';
import { TUTORIAL_LANGUAGES } from '@duncit/utils';
import { LEARNING_VIDEO_LIMITS, type VideoFormOutput, type VideoFormValues } from './video.types';

interface Props {
  control: Control<VideoFormValues, unknown, VideoFormOutput>;
}

/** The words about the video, and its language, code and status. */
export default function DetailsFields({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Stack spacing={2}>
      <Typography variant="overline" component="h3">
        {t('learning.uploads.sectionDetails')}
      </Typography>
      <RhfTextField control={control} name="title" id="video-title" label={t('learning.uploads.fieldTitle')} required slotProps={{ htmlInput: { maxLength: LEARNING_VIDEO_LIMITS.titleMax } }} />
      <RhfTextField
        control={control}
        name="description"
        id="video-description"
        label={t('learning.uploads.fieldDescription')}
        multiline
        minRows={3}
        slotProps={{ htmlInput: { maxLength: LEARNING_VIDEO_LIMITS.descriptionMax } }}
      />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <RhfTextField control={control} name="language" id="video-language" label={t('learning.uploads.fieldLanguage')} select sx={{ flex: 1 }}>
          {TUTORIAL_LANGUAGES.map((language) => (
            <MenuItem key={language} value={language}>
              {t(language === 'hi' ? 'learning.uploads.languageHindi' : 'learning.uploads.languageEnglish')}
            </MenuItem>
          ))}
        </RhfTextField>
        <RhfTextField control={control} name="status" id="video-status" label={t('learning.uploads.fieldStatus')} select sx={{ flex: 1 }}>
          <MenuItem value="DRAFT">{t('learning.uploads.statusDraft')}</MenuItem>
          <MenuItem value="PUBLISHED">{t('learning.uploads.statusPublished')}</MenuItem>
        </RhfTextField>
      </Stack>
      <RhfTextField
        control={control}
        name="pair_key"
        id="video-pair-key"
        label={t('learning.uploads.fieldPairKey')}
        hint={t('learning.uploads.pairKeyHint')}
        slotProps={{ htmlInput: { maxLength: LEARNING_VIDEO_LIMITS.pairKeyMax } }}
      />
    </Stack>
  );
}
