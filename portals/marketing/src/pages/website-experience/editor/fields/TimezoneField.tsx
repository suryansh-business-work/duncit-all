import { useMemo } from 'react';
import { useController, useFormContext } from 'react-hook-form';
import { Autocomplete, TextField } from '@mui/material';
import { supportedTimeZones } from '@duncit/shell';
import { useTranslation } from '@duncit/app-settings';
import type { ExperienceFormValues } from '../../types';

/** The time zone its dates are read in. */
export default function TimezoneField() {
  const { t } = useTranslation();
  const { control } = useFormContext<ExperienceFormValues>();
  const { field, fieldState } = useController({ control, name: 'timezone' });
  const zones = useMemo(() => {
    const known = supportedTimeZones();
    return known.includes(field.value) ? known : [field.value, ...known];
  }, [field.value]);

  return (
    <Autocomplete<string, false, true>
      disableClearable
      options={zones}
      value={field.value}
      onChange={(_event, zone) => field.onChange(zone)}
      onBlur={field.onBlur}
      renderInput={(params) => (
        <TextField {...params} inputRef={field.ref} label={t('marketing.websiteExperience.timezone')} error={Boolean(fieldState.error)} helperText={fieldState.error?.message ?? t('marketing.websiteExperience.timezoneHint')} />
      )}
    />
  );
}
