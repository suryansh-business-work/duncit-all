import { Controller } from 'react-hook-form';
import { addMinutes } from 'date-fns';
import { Stack, Typography } from '@mui/material';
import { DateTimePicker } from '@mui/x-date-pickers/DateTimePicker';
import { formatDurationBetween } from '../../../utils/dateFormat';
import { requiredLabel } from '../../../forms/components/requiredLabel';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import { testIdProps } from '../../../utils/testIdProps';
import { MIN_POD_DURATION_MINUTES } from './create-pod.form';
import type { CreatePodForm } from './create-pod.types';
import MinAdvanceNote from './MinAdvanceNote';
import { usePodMinAdvance } from './usePodMinAdvance';

/** A window picked by hand, for a pod with no venue calendar to book: a virtual
 * pod or the host's own venue. Native twin. */
export default function PodScheduleFields({ form }: Readonly<{ form: CreatePodForm }>) {
  const {
    control,
    watch,
    formState: { errors },
  } = form;
  const { t } = useTranslation();
  const minAdvance = usePodMinAdvance();
  // Every day before the host's first allowed one is disabled in the picker.
  const minStartDateTime = minAdvance ? new Date(Math.max(Date.now(), minAdvance.startMs)) : new Date();
  const startDateTime = watch('pod_date_time');
  const duration = formatDurationBetween(startDateTime, watch('pod_end_date_time'));
  // The end picker only opens times after the start — the first 30 minutes are
  // blocked too, since that is the minimum pod length. Native twin.
  const minEndDateTime = startDateTime
    ? addMinutes(startDateTime, MIN_POD_DURATION_MINUTES)
    : new Date();

  return (
    <Stack spacing={2} sx={{ ...SURFACE_SX, p: 2 }}>
      <MinAdvanceNote minAdvance={minAdvance} />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <Controller
          control={control}
          name="pod_date_time"
          render={({ field }) => (
            <DateTimePicker
              label={requiredLabel(t('mweb.createPod.startDateTime'), true)}
              value={field.value}
              onChange={field.onChange}
              minDateTime={minStartDateTime}
              slotProps={{
                textField: {
                  fullWidth: true,
                  error: !!errors.pod_date_time,
                  helperText: errors.pod_date_time?.message,
                  ...testIdProps('pod_date_time'),
                  slotProps: { htmlInput: { ...testIdProps('pod_date_time-input') } },
                }}}
            />
          )}
        />
        <Controller
          control={control}
          name="pod_end_date_time"
          render={({ field }) => (
            <DateTimePicker
              label={requiredLabel(t('mweb.createPod.endDateTime'), true)}
              value={field.value}
              onChange={field.onChange}
              minDateTime={minEndDateTime}
              slotProps={{
                textField: {
                  fullWidth: true,
                  error: !!errors.pod_end_date_time,
                  helperText: errors.pod_end_date_time?.message,
                  ...testIdProps('pod_end_date_time'),
                  slotProps: { htmlInput: { ...testIdProps('pod_end_date_time-input') } },
                }}}
            />
          )}
        />
      </Stack>
      {duration && (
        <Typography data-testid="pod-duration" variant="body2" sx={{ color: 'text.secondary', fontWeight: 600 }}>
          {t('mweb.createPod.totalDuration', { vars: { duration } })}
        </Typography>
      )}
    </Stack>
  );
}
