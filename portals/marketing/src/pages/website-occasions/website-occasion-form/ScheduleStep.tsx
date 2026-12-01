import { useId } from 'react';
import { useController, useFormContext, useWatch } from 'react-hook-form';
import { FormControl, FormControlLabel, FormHelperText, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import type { WebsiteOccasionRecurrence, WebsiteOccasionType } from '@duncit/gql-types';
import { useTranslation } from '@duncit/app-settings';
import MomentInZone from '../../website-experience/component-form/MomentInZone';
import TimezoneField from '../../website-experience/editor/fields/TimezoneField';
import { RECURRENCES, RECURRENCE_HINT, RECURRENCE_LABEL } from '../copy';
import { EMPTY_WINDOW, type OccasionFormValues } from './website-occasion.types';
import WindowsField from './WindowsField';

/** Whether it comes back, and how. A date that moves from year to year cannot simply repeat. */
function RecurrenceField({ movable }: Readonly<{ movable: boolean }>) {
  const { t } = useTranslation();
  const labelId = useId();
  const { control, getValues, setValue } = useFormContext<OccasionFormValues>();
  const { field, fieldState } = useController({ control, name: 'recurrence' });

  const pick = (recurrence: WebsiteOccasionRecurrence) => {
    field.onChange(recurrence);
    if (recurrence !== 'CUSTOM' || getValues('windows').length > 0) return;
    const { starts_at, ends_at } = getValues();
    // What was written as its one window becomes the first year's.
    setValue('windows', [starts_at || ends_at ? { starts_at, ends_at } : EMPTY_WINDOW], { shouldDirty: true });
  };

  return (
    <FormControl error={Boolean(fieldState.error)}>
      <FormLabel id={labelId}>{t('marketing.websiteOccasions.recurrence.label')}</FormLabel>
      <RadioGroup aria-labelledby={labelId} value={field.value} onChange={(_event, value) => pick(value as WebsiteOccasionRecurrence)} onBlur={field.onBlur}>
        {RECURRENCES.map((recurrence) => (
          <FormControlLabel
            key={recurrence}
            value={recurrence}
            disabled={movable && recurrence === 'ANNUAL'}
            control={<Radio />}
            label={
              <Stack>
                <Typography variant="body2">{t(RECURRENCE_LABEL[recurrence])}</Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {t(movable && recurrence === 'ANNUAL' ? 'marketing.websiteOccasions.recurrence.movable' : RECURRENCE_HINT[recurrence])}
                </Typography>
              </Stack>
            }
          />
        ))}
      </RadioGroup>
      {fieldState.error && <FormHelperText>{fieldState.error.message}</FormHelperText>}
    </FormControl>
  );
}

/** When the occasion shows. */
export default function ScheduleStep({ types }: Readonly<{ types: readonly WebsiteOccasionType[] }>) {
  const { t } = useTranslation();
  const { control } = useFormContext<OccasionFormValues>();
  const [recurrence, occasionType] = useWatch({ control, name: ['recurrence', 'occasion_type'] });
  const movable = types.some(({ key, movable: moves }) => moves && key === occasionType);

  return (
    <Stack spacing={2}>
      <TimezoneField />
      <RecurrenceField movable={movable} />
      {recurrence === 'CUSTOM' ? (
        <WindowsField />
      ) : (
        <>
          <MomentInZone name="starts_at" label={t('marketing.websiteExperience.startsAt')} required />
          <MomentInZone name="ends_at" label={t('marketing.websiteExperience.endsAt')} required />
        </>
      )}
    </Stack>
  );
}
