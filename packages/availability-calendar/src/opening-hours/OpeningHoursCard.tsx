import { useEffect, useMemo } from 'react';
import { useMutation } from '@apollo/client/react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { ambientTimeFormat, useTranslation } from '@duncit/app-settings';
import { formatClockTime } from '@duncit/datetime';
import {
  makeOpeningHoursSchema,
  openingHoursSummary,
  openingHoursValues,
  toOpeningHoursInput,
  type OpeningHoursSource,
  type OpeningHoursValues,
} from '@duncit/forms/schemas';
import { fireAndForget } from '@duncit/logs';
import { weekdayLabels } from '@duncit/slots';
import { PinnedAction } from '@duncit/ui/pinned-action';
import { UPDATE_VENUE_SETTINGS } from '../queries';
import TimeOfDayField from '../TimeOfDayField';
import { setupLog } from '../venue-spaces/log';
import SaveFooter from '../venue-spaces/SaveFooter';
import { useSaveState } from '../venue-spaces/useSaveState';

interface Props {
  venueId: string;
  settings: OpeningHoursSource | null | undefined;
  /** Re-reads the venues, whose settings hold the hours. */
  onSaved: () => Promise<unknown>;
}

/**
 * Venue Options > Opening hours, on the Partner app and mWeb: when the venue
 * opens and closes, the days it is closed every week, and both said back in one
 * plain sentence. The native apps have the Tamagui twin.
 */
export default function OpeningHoursCard({ venueId, settings, onSaved }: Readonly<Props>) {
  const { t } = useTranslation();
  const days = useMemo(() => weekdayLabels(t), [t]);
  const schema = useMemo(() => makeOpeningHoursSchema(t), [t]);
  // Compared as text: a background refresh hands back a fresh object, and
  // resetting on that would wipe what the owner is changing.
  const stored = JSON.stringify(openingHoursValues(settings));
  const { control, handleSubmit, reset, formState } = useForm<OpeningHoursValues>({
    resolver: zodResolver(schema),
    defaultValues: openingHoursValues(settings),
  });
  const [open, close, weekly_off_days] = useWatch({ control, name: ['open', 'close', 'weekly_off_days'] });
  const [update] = useMutation(UPDATE_VENUE_SETTINGS);
  const status = useSaveState();
  useEffect(() => reset(JSON.parse(stored) as OpeningHoursValues), [stored, reset]);

  const clock = (time: string) => formatClockTime(time, ambientTimeFormat());
  const summary = openingHoursSummary(t, { open, close, weekly_off_days }, clock, days.full);

  const submit = handleSubmit((values) =>
    status.run(async () => {
      try {
        await update({ variables: { venue_doc_id: venueId, input: toOpeningHoursInput(values) } });
      } catch (error) {
        setupLog.warn('openingHours', 'save', { error, venue_id: venueId });
        throw error;
      }
      reset(values);
      await onSaved();
    }),
  );

  return (
    <Card variant="outlined" data-testid="opening-hours">
      <CardContent>
        <Stack
          component="form"
          noValidate
          spacing={2.5}
          aria-label={t('partners.venueSetup.hoursTitle')}
          onSubmit={(event) => fireAndForget(submit(event), setupLog, 'openingHours', 'submit')}
        >
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TimeOfDayField control={control} name="open" label={t('partners.venueSetup.opensAt')} testId="opening-hours-open" />
            <TimeOfDayField control={control} name="close" label={t('partners.venueSetup.closesAt')} testId="opening-hours-close" />
          </Stack>
          <Controller
            control={control}
            name="weekly_off_days"
            render={({ field }) => (
              <Stack spacing={1}>
                <Typography variant="subtitle2" component="p" id="weekly-off-label">
                  {t('partners.venueSetup.weeklyOff')}
                </Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {t('partners.venueSetup.weeklyOffHint')}
                </Typography>
                <Stack direction="row" role="group" aria-labelledby="weekly-off-label" useFlexGap spacing={1} sx={{ flexWrap: 'wrap' }}>
                  {days.short.map((label, day) => {
                    const off = field.value.includes(day);
                    return (
                      <Chip
                        key={days.full[day]}
                        label={label}
                        aria-label={days.full[day]}
                        aria-pressed={off}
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
          {summary && (
            <Typography variant="body2" role="status" sx={{ fontWeight: 600 }} data-testid="opening-hours-summary">
              {summary}
            </Typography>
          )}
          <PinnedAction testId="opening-hours-bar">
            <SaveFooter testId="opening-hours" status={status} dirty={formState.isDirty} />
          </PinnedAction>
        </Stack>
      </CardContent>
    </Card>
  );
}
