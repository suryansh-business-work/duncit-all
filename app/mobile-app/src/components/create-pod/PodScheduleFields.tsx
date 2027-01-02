import { Control, Controller } from 'react-hook-form';
import { addMinutes } from 'date-fns';
import { Text } from 'tamagui';

import { useTranslation } from '@/hooks/useTranslation';
import { SurfaceCard } from '@/components/SurfaceCard';
import { DateTimeField } from './DateTimeField';
import { MIN_POD_DURATION_MINUTES } from './create-pod.form';
import { MinAdvanceNote, usePodMinAdvanceRule } from './PodMinAdvance';
import type { CreatePodFormValues } from './create-pod.types';

/** A window picked by hand, for a pod with no venue calendar to book: a virtual
 * pod or the host's own venue. mWeb twin: PodScheduleFields. */
export function PodScheduleFields({
  control,
  startDateTime,
  duration,
}: Readonly<{
  control: Control<CreatePodFormValues>;
  startDateTime: Date | null;
  duration: string | null;
}>) {
  const { t } = useTranslation();
  const minAdvance = usePodMinAdvanceRule();
  // Every day before the host's first allowed one is blocked on the sheet.
  const minStartDateTime = minAdvance
    ? new Date(Math.max(Date.now(), minAdvance.startMs))
    : new Date();
  // The end picker only opens times after the start — the first 30 minutes
  // are blocked too, since that is the minimum pod length.
  const minEndDateTime = startDateTime ? addMinutes(startDateTime, MIN_POD_DURATION_MINUTES) : null;

  return (
    <SurfaceCard gap={14}>
      <MinAdvanceNote />
      <Controller
        control={control}
        name="pod_date_time_text"
        render={({ field, fieldState }) => (
          <DateTimeField
            label={t('mweb.createPod.startDateTime')}
            required
            value={field.value}
            onChange={field.onChange}
            minDateTime={minStartDateTime}
            error={fieldState.error?.message}
            testID="pod_date_time_text"
          />
        )}
      />
      <Controller
        control={control}
        name="pod_end_date_time_text"
        render={({ field, fieldState }) => (
          <DateTimeField
            label={t('mweb.createPod.endDateTime')}
            required
            value={field.value}
            onChange={field.onChange}
            minDateTime={minEndDateTime}
            error={fieldState.error?.message}
            testID="pod_end_date_time_text"
          />
        )}
      />
      {duration ? (
        <Text testID="pod-duration" fontSize={14} fontWeight="600" color="$muted">
          {t('mweb.createPod.totalDuration', { vars: { duration } })}
        </Text>
      ) : null}
    </SurfaceCard>
  );
}
