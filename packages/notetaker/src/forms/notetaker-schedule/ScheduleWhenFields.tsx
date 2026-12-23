import { Controller, useWatch, type Control } from 'react-hook-form';
import { FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack } from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { RhfSwitch } from '@duncit/forms';
import { useTranslation } from '../../i18n';
import type { NotetakerScheduleFormValues } from './notetaker-schedule.types';

const WHEN_LABEL_ID = 'notetaker-schedule-when-label';

/** Now or at a time; for a time, the picker (admin's date format, from the portal's provider) and Join on its own. */
export default function ScheduleWhenFields({ control }: Readonly<{ control: Control<NotetakerScheduleFormValues> }>) {
  const { t } = useTranslation();
  const when = useWatch({ control, name: 'when' });
  return (
    <Stack spacing={2}>
      <FormControl>
        <FormLabel id={WHEN_LABEL_ID}>{t('notetaker.schedule.when')}</FormLabel>
        <Controller
          control={control}
          name="when"
          render={({ field }) => (
            <RadioGroup row aria-labelledby={WHEN_LABEL_ID} value={field.value} onChange={(event) => field.onChange(event.target.value)} name={field.name}>
              <FormControlLabel value="now" control={<Radio />} label={t('notetaker.schedule.now')} />
              <FormControlLabel value="later" control={<Radio />} label={t('notetaker.schedule.later')} />
            </RadioGroup>
          )}
        />
      </FormControl>
      {when === 'later' && (
        <>
          <Controller
            control={control}
            name="scheduled_at"
            render={({ field, fieldState }) => (
              <DateTimePicker
                label={t('notetaker.schedule.at')}
                value={field.value}
                onChange={field.onChange}
                disablePast
                inputRef={field.ref}
                slotProps={{
                  textField: { required: true, fullWidth: true, onBlur: field.onBlur, error: !!fieldState.error, helperText: fieldState.error?.message ?? ' ' },
                }}
              />
            )}
          />
          <RhfSwitch control={control} name="auto_join" label={t('notetaker.schedule.autoJoin')} hint={t('notetaker.schedule.autoJoinHint')} />
        </>
      )}
    </Stack>
  );
}
