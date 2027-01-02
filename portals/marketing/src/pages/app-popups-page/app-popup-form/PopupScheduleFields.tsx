import { Controller, type Control } from 'react-hook-form';
import { Box, FormControlLabel, FormHelperText, Grid, MenuItem, Switch } from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { RhfTextField } from '@duncit/forms';
import { platformOptions, type AppPopupFormValues } from './app-popup.types';
import { useTranslation } from '@duncit/app-settings';

interface Props {
  control: Control<AppPopupFormValues>;
}

/**
 * When the popup runs, where it runs, and whether it runs at all.
 *
 * The window is the only thing that starts and stops a campaign — nothing is
 * scheduled server-side, so the dates here are the whole mechanism.
 */
export default function PopupScheduleFields({ control }: Readonly<Props>) {
  const { t } = useTranslation();
  return (
    <Grid container spacing={2}>
      <Grid
        size={{
          xs: 12,
          sm: 6
        }}>
        <Controller
          control={control}
          name="start_at"
          render={({ field, fieldState }) => (
            <DateTimePicker
              label={t('marketing.common.starts')}
              value={field.value}
              onChange={field.onChange}
              slotProps={{
                textField: {
                  size: 'small',
                  fullWidth: true,
                  required: true,
                  error: !!fieldState.error,
                  helperText: fieldState.error?.message ?? t('marketing.appPopups.startsHint'),
                }}}
            />
          )}
        />
      </Grid>

      <Grid
        size={{
          xs: 12,
          sm: 6
        }}>
        <Controller
          control={control}
          name="end_at"
          render={({ field, fieldState }) => (
            <DateTimePicker
              label={t('marketing.common.ends')}
              value={field.value}
              onChange={field.onChange}
              slotProps={{
                textField: {
                  size: 'small',
                  fullWidth: true,
                  required: true,
                  error: !!fieldState.error,
                  helperText: fieldState.error?.message ?? t('marketing.appPopups.endsHint'),
                }}}
            />
          )}
        />
      </Grid>

      <Grid
        size={{
          xs: 12,
          sm: 6
        }}>
        <RhfTextField
          control={control}
          name="platform"
          label={t('marketing.appPopups.targetPlatform')}
          select
          required
          hint={t('marketing.appPopups.platformHint')}
        >
          {platformOptions(t).map((option) => (
            <MenuItem key={option.value} value={option.value}>
              {option.label}
            </MenuItem>
          ))}
        </RhfTextField>
      </Grid>

      <Grid
        size={{
          xs: 12,
          sm: 6
        }}>
        <Controller
          control={control}
          name="enabled"
          render={({ field }) => (
            <Box>
              <FormControlLabel
                control={<Switch checked={field.value} onChange={field.onChange} slotProps={{ input: { 'aria-describedby': 'app-popup-enabled-hint' } }} />}
                label={t('marketing.appPopups.enabled')}
              />
              <FormHelperText id="app-popup-enabled-hint">{t('marketing.appPopups.enabledHint')}</FormHelperText>
            </Box>
          )}
        />
        <Controller
          control={control}
          name="close_button_enabled"
          render={({ field }) => (
            <Box>
              <FormControlLabel
                control={<Switch checked={field.value} onChange={field.onChange} slotProps={{ input: { 'aria-describedby': 'app-popup-close-button-hint' } }} />}
                label={t('marketing.appPopups.showCloseButton')}
              />
              <FormHelperText id="app-popup-close-button-hint">{t('marketing.appPopups.closeButtonHint')}</FormHelperText>
            </Box>
          )}
        />
      </Grid>
    </Grid>
  );
}
