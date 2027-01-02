import type { Control } from 'react-hook-form';
import { Grid, Stack } from '@mui/material';
import { RhfSelect, RhfSwitch, RhfTextField } from '@duncit/forms';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import {
  MAX_LENGTH_SEC,
  MAX_VIDEO_MB,
  VIDEO_FORMATS,
  type TutorialSettingsOutput,
  type TutorialSettingsValues,
} from './settings.types';

interface Props {
  control: Control<TutorialSettingsValues, unknown, TutorialSettingsOutput>;
}

const FORMAT_OPTIONS = VIDEO_FORMATS.map((value) => ({ value, label: value.toUpperCase() }));

/** What a video must look like to be accepted. */
export default function RuleFields({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <SectionCard title={t('support.tutorialSettings.rulesTitle')} subtitle={t('support.tutorialSettings.rulesHint')}>
      <Stack spacing={1}>
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <RhfTextField
              control={control}
              name="max_video_mb" hint={t('support.tutorialSettings.maxMbAbout')}
              type="number"
              label={t('support.tutorialSettings.fieldMaxMb')}
              slotProps={{ htmlInput: { min: 1, max: MAX_VIDEO_MB, 'data-testid': 'tutorial-settings-max-mb' } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <RhfSelect
              control={control}
              name="allowed_video_formats" hint={t('support.tutorialSettings.formatsAbout')}
              multiple
              options={FORMAT_OPTIONS}
              label={t('support.tutorialSettings.fieldFormats')}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <RhfTextField
              control={control}
              name="min_duration_sec" hint={t('support.tutorialSettings.minLengthAbout')}
              type="number"
              label={t('support.tutorialSettings.fieldMinLength')}
              slotProps={{ htmlInput: { min: 0, max: MAX_LENGTH_SEC, 'data-testid': 'tutorial-settings-min-length' } }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <RhfTextField
              control={control}
              name="max_duration_sec" hint={t('support.tutorialSettings.maxLengthAbout')}
              type="number"
              label={t('support.tutorialSettings.fieldMaxLength')}
              slotProps={{ htmlInput: { min: 1, max: MAX_LENGTH_SEC, 'data-testid': 'tutorial-settings-max-length' } }}
            />
          </Grid>
        </Grid>
        <RhfSwitch control={control} name="require_vertical" hint={t('support.tutorialSettings.verticalAbout')} label={t('support.tutorialSettings.fieldVertical')} />
        <RhfSwitch control={control} name="require_thumbnail" hint={t('support.tutorialSettings.thumbnailAbout')} label={t('support.tutorialSettings.fieldNeedThumbnail')} />
        <RhfSwitch control={control} name="require_description" hint={t('support.tutorialSettings.descriptionAbout')} label={t('support.tutorialSettings.fieldNeedDescription')} />
      </Stack>
    </SectionCard>
  );
}
