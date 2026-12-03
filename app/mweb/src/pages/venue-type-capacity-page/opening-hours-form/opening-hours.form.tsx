import { useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { Controller, useForm, type Control, type Resolver } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { format, isValid, parse } from 'date-fns';
import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { fireAndForget, logs } from '@duncit/logs';
import { weekdayLabels } from '@duncit/slots';
import { useTranslation } from '../../../i18n/useTranslation';
import { UPDATE_VENUE_SETUP_SETTINGS } from '../../venue-setup-shared/queries';
import SetupSaveBar from '../../venue-setup-shared/SetupSaveBar';
import { useSetupSave } from '../../venue-setup-shared/useSetupSave';
import {
  WEEK_DAYS,
  makeOpeningHoursSchema,
  openingHoursValues,
  toOpeningHoursInput,
  type OpeningHoursSource,
  type OpeningHoursValues,
} from './opening-hours.types';

/** The wire format of a time of day (`operating_hours.open|close`), not a display format. */
const CLOCK = 'HH:mm';

interface TimeProps {
  control: Control<OpeningHoursValues>;
  name: 'open' | 'close';
  label: string;
}

/** An 'HH:mm' form value on the MUI X time picker, shown in the admin's clock format. */
function TimeOfDayField({ control, name, label }: Readonly<TimeProps>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <TimePicker
          label={label}
          value={parse(field.value, CLOCK, new Date())}
          onChange={(next) => field.onChange(next && isValid(next) ? format(next, CLOCK) : '')}
          slotProps={{
            textField: {
              size: 'small',
              fullWidth: true,
              error: !!fieldState.error,
              helperText: fieldState.error?.message ?? ' ',
              ...({ 'data-testid': `opening-hours-${name}` } as object),
            },
          }}
        />
      )}
    />
  );
}

interface Props {
  venueId: string;
  settings: OpeningHoursSource | null | undefined;
  /** Re-reads the venues, whose settings hold the hours. */
  onSaved: () => Promise<unknown>;
}

/**
 * When the venue opens and closes, and the days it is closed every week —
 * `updateVenueSettings` with only those two fields. The native app's
 * OpeningHoursCard and the Partner app's OpeningHoursForm, on mWeb.
 */
export default function OpeningHoursForm({ venueId, settings, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const days = useMemo(() => weekdayLabels(t), [t]);
  const resolver = useMemo(
    () => zodResolver(makeOpeningHoursSchema(t)) as unknown as Resolver<OpeningHoursValues>,
    [t],
  );
  const form = useForm<OpeningHoursValues>({ resolver, defaultValues: openingHoursValues(settings) });
  const [update] = useMutation(UPDATE_VENUE_SETUP_SETTINGS);
  const status = useSetupSave();

  const submit = form.handleSubmit((values) =>
    status.run(async () => {
      await update({ variables: { venue_doc_id: venueId, input: toOpeningHoursInput(values) } });
      form.reset(values);
      await onSaved();
    }),
  );

  return (
    <Card variant="outlined" data-testid="opening-hours">
      <CardContent>
        <form noValidate onSubmit={(event) => fireAndForget(submit(event), logs.mWeb, 'openingHours', 'submit')}>
          <Stack spacing={2.5}>
            <Stack spacing={0.5}>
              <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 800 }}>
                {t('partners.venueSetup.hoursTitle')}
              </Typography>
              <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                {t('partners.venueSetup.hoursSubtitle')}
              </Typography>
            </Stack>
            <Stack direction="row" spacing={1.5}>
              <TimeOfDayField control={form.control} name="open" label={t('partners.venueSetup.opensAt')} />
              <TimeOfDayField control={form.control} name="close" label={t('partners.venueSetup.closesAt')} />
            </Stack>
            <Controller
              control={form.control}
              name="weekly_off_days"
              render={({ field }) => (
                <Stack spacing={0.75}>
                  <Typography variant="subtitle2" component="p" id="weekly-off-label" sx={{ fontWeight: 700 }}>
                    {t('partners.venueSetup.weeklyOff')}
                  </Typography>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('partners.venueSetup.weeklyOffHint')}
                  </Typography>
                  <Stack direction="row" role="group" aria-labelledby="weekly-off-label" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                    {WEEK_DAYS.map((day) => {
                      const off = field.value.includes(day);
                      return (
                        <Chip
                          key={day}
                          role="checkbox"
                          aria-checked={off}
                          aria-label={days.full[day]}
                          label={days.short[day]}
                          color={off ? 'primary' : 'default'}
                          variant={off ? 'filled' : 'outlined'}
                          onClick={() => field.onChange(off ? field.value.filter((d) => d !== day) : [...field.value, day])}
                          data-testid={`opening-hours-off-${day}`}
                        />
                      );
                    })}
                  </Stack>
                </Stack>
              )}
            />
            <SetupSaveBar
              testId="opening-hours"
              saving={status.saving}
              saved={status.saved}
              error={status.error}
              dirty={form.formState.isDirty}
            />
          </Stack>
        </form>
      </CardContent>
    </Card>
  );
}
