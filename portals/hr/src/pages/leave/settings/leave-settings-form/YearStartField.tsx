import { Controller, type Control } from 'react-hook-form';
import { MenuItem, TextField } from '@mui/material';
import { useTranslation } from '@duncit/app-settings';
import { monthNames } from './calendar-names';
import type { LeaveSettingsFormValues } from './leave-settings.types';

/**
 * The month a leave year starts in, kept as the API's month NUMBER (1 =
 * January). Only the twelve months can be picked, so it cannot hold a value
 * the rules would refuse.
 */
export default function YearStartField({ control }: Readonly<{ control: Control<LeaveSettingsFormValues> }>) {
  const { t, locale } = useTranslation();
  return (
    <Controller
      control={control}
      name="leave_year_start_month"
      render={({ field: { ref, value, onChange, onBlur } }) => (
        <TextField
          select
          fullWidth
          label={t('hrOps.leave.settings.yearStart')}
          inputRef={ref}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
          onBlur={onBlur}
          helperText={t('hrOps.leave.settings.yearStartHint')}
        >
          {monthNames(locale).map((name, index) => (
            <MenuItem key={name} value={index + 1}>
              {name}
            </MenuItem>
          ))}
        </TextField>
      )}
    />
  );
}
