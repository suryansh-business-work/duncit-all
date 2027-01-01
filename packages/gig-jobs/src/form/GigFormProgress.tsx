import { Box, Stack, Typography } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { gigFormStepKeys } from '@duncit/utils';

/** The three steps, the ones reached filled in. */
export default function GigFormProgress({ step }: Readonly<{ step: number }>) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1} component="ol" aria-label={t('gigJobs.form.stepsLabel')} sx={{ listStyle: 'none', p: 0, m: 0 }}>
      {gigFormStepKeys().map((key, index) => (
        <Box component="li" key={key} aria-current={index === step ? 'step' : undefined} sx={{ flex: 1 }}>
          <Box sx={{ height: 4, borderRadius: 2, mb: 0.75, bgcolor: index <= step ? 'primary.main' : 'action.selected' }} />
          <Typography variant="caption" sx={{ fontWeight: 600, color: index === step ? 'text.primary' : 'text.secondary' }}>
            {t(key)}
          </Typography>
        </Box>
      ))}
    </Stack>
  );
}
