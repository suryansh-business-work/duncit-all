import { Controller, type Control } from 'react-hook-form';
import { Checkbox, FormControl, FormControlLabel, FormGroup, FormHelperText, FormLabel } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { weekdayNames } from './calendar-names';
import type { LeaveSettingsFormValues } from './leave-settings.types';

/** The weekly off days as one checkbox per weekday, in a labelled group. */
export default function WeekdayChecks({ control }: Readonly<{ control: Control<LeaveSettingsFormValues> }>) {
  const { t, locale } = useTranslation();
  const names = weekdayNames(locale);
  return (
    <Controller
      control={control}
      name="weekly_off_days"
      render={({ field: { value, onChange }, fieldState }) => (
        <FormControl component="fieldset" error={!!fieldState.error} variant="standard">
          <FormLabel component="legend">{t('hrOps.leave.settings.weeklyOff')}</FormLabel>
          <FormGroup row>
            {names.map((name, day) => (
              <FormControlLabel
                key={name}
                label={name}
                control={
                  <Checkbox
                    checked={value.includes(day)}
                    onChange={(event) => onChange(event.target.checked ? [...value, day].sort((a, b) => a - b) : value.filter((d) => d !== day))}
                  />
                }
              />
            ))}
          </FormGroup>
          <FormHelperText>{fieldState.error?.message ?? t('hrOps.leave.settings.weeklyOffHint')}</FormHelperText>
        </FormControl>
      )}
    />
  );
}
