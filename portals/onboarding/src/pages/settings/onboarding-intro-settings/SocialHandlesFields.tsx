import { Controller, type Control } from 'react-hook-form';
import { Alert, Card, InputAdornment, Stack, TextField, Typography } from '@mui/material';
import LanguageIcon from '@mui/icons-material/Language';
import { useTranslation } from '@duncit/app-settings';
import type { OnboardingIntroSettingsValues } from './onboarding-intro-settings.types';

interface Props {
  control: Control<OnboardingIntroSettingsValues>;
}

/** "Social Media Handles" on the Host, Venue and Club Admin survey pages. Only
 * the website is set here: Duncit's profile on each network is kept in
 * Marketing › Social Accounts › Profile Links, and the survey pages show those. */
export default function SocialHandlesFields({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined" component="section" aria-labelledby="social-handles-heading" sx={{ p: 2 }}>
      <Stack spacing={2}>
        <Typography id="social-handles-heading" variant="subtitle1" component="h2">
          {t('onboarding.settingsPage.socialHandles')}
        </Typography>
        <Alert severity="info" data-testid="social-profiles-moved">
          {t('onboarding.settingsPage.socialProfilesMoved')}
        </Alert>
        <Controller
          name="social_handles.website_url"
          control={control}
          render={({ field, fieldState }) => (
            <TextField
              {...field}
              data-testid="social-handle-website_url"
              label={t('onboarding.settingsPage.socialWebsite')}
              type="url"
              fullWidth
              error={!!fieldState.error}
              helperText={fieldState.error?.message ? t(fieldState.error.message) : undefined}
              slotProps={{
                input: { startAdornment: <InputAdornment position="start"><LanguageIcon fontSize="small" /></InputAdornment> },
              }}
            />
          )}
        />
      </Stack>
    </Card>
  );
}
