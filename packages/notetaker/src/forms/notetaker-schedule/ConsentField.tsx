import { Controller, type Control } from 'react-hook-form';
import { Checkbox, FormControl, FormControlLabel, FormHelperText } from '@mui/material';
import { useTranslation } from '../../i18n';
import type { NotetakerScheduleFormValues } from './notetaker-schedule.types';

const HELP_ID = 'notetaker-consent-help';

/** The required box: the person confirms everyone in the meeting is told it is recorded. */
export default function ConsentField({ control }: Readonly<{ control: Control<NotetakerScheduleFormValues> }>) {
  const { t } = useTranslation();
  return (
    <Controller
      control={control}
      name="consent_confirmed"
      render={({ field, fieldState }) => (
        <FormControl error={!!fieldState.error} required>
          <FormControlLabel
            control={
              <Checkbox
                checked={field.value}
                onChange={(event) => field.onChange(event.target.checked)}
                onBlur={field.onBlur}
                slotProps={{ input: { ref: field.ref, 'aria-describedby': HELP_ID, 'aria-required': true } }}
              />
            }
            label={t('notetaker.schedule.consent')}
          />
          <FormHelperText id={HELP_ID} sx={{ ml: 0 }}>
            {fieldState.error?.message ?? t('notetaker.schedule.consentHint')}
          </FormHelperText>
        </FormControl>
      )}
    />
  );
}
