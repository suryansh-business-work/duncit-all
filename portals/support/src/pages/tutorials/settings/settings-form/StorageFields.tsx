import { Controller, useWatch, type Control } from 'react-hook-form';
import { Alert, FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { SectionCard } from '@duncit/ui';
import { useTranslation } from '@duncit/shell';
import { IMAGEKIT_MAX_MB, type TutorialSettingsOutput, type TutorialSettingsValues } from './settings.types';

interface Props {
  control: Control<TutorialSettingsValues, unknown, TutorialSettingsOutput>;
}

/** Automatic, the VPS, or ImageKit — and what that means for the size limit. */
export default function StorageFields({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  const storage = useWatch({ control, name: 'video_storage' });
  const maxMb = Number(useWatch({ control, name: 'max_video_mb' }));
  const options = [
    { value: 'AUTO', label: t('support.tutorialSettings.storageAuto'), hint: t('support.tutorialSettings.storageAutoHint') },
    { value: 'VPS', label: t('support.tutorialSettings.storageVps'), hint: t('support.tutorialSettings.storageVpsHint') },
    { value: 'IMAGEKIT', label: t('support.tutorialSettings.storageImagekit'), hint: t('support.tutorialSettings.storageImagekitHint') },
  ];
  return (
    <SectionCard title={t('support.tutorialSettings.storageTitle')} subtitle={t('support.tutorialSettings.storageHint')}>
      <Stack spacing={1.5}>
        <Controller
          control={control}
          name="video_storage"
          render={({ field }) => (
            <FormControl>
              <FormLabel id="tutorial-storage-label">{t('support.tutorialSettings.fieldStorage')}</FormLabel>
              <RadioGroup aria-labelledby="tutorial-storage-label" value={field.value} onChange={field.onChange} onBlur={field.onBlur}>
                {options.map((option) => (
                  <FormControlLabel
                    key={option.value}
                    value={option.value}
                    control={<Radio slotProps={{ input: { 'aria-describedby': `tutorial-storage-${option.value}` } }} />}
                    data-testid={`tutorial-storage-${option.value}`}
                    sx={{ alignItems: 'flex-start', my: 0.5 }}
                    label={
                      <Stack sx={{ pt: 1 }}>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                          {option.label}
                        </Typography>
                        <Typography variant="caption" id={`tutorial-storage-${option.value}`} sx={{ color: 'text.secondary' }}>
                          {option.hint}
                        </Typography>
                      </Stack>
                    }
                  />
                ))}
              </RadioGroup>
            </FormControl>
          )}
        />
        {storage === 'IMAGEKIT' && maxMb > IMAGEKIT_MAX_MB && (
          <Alert severity="info" data-testid="tutorial-storage-cap">
            {t('support.tutorialSettings.imagekitCapNote', { vars: { mb: IMAGEKIT_MAX_MB } })}
          </Alert>
        )}
      </Stack>
    </SectionCard>
  );
}
