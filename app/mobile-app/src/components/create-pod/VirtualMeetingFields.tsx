import { Control, Controller } from 'react-hook-form';
import { YStack } from 'tamagui';
import { meetingPlatformOptions } from '@duncit/utils';

import { useTranslation } from '@/hooks/useTranslation';
import { FormTextField } from '@/components/FormTextField';
import { SurfaceCard } from '@/components/SurfaceCard';
import { ChipSelectField } from './ChipSelectField';
import { PodScheduleFields } from './PodScheduleFields';
import { OnScreen } from './ScreenGate';
import type { CreatePodFormValues } from './create-pod.types';

/**
 * Meeting details + schedule for a virtual pod — the venue/slot twin.
 *
 * Lifted out of VenueSlotStep, which was well past the 200-line rule and is the
 * physical branch's home. The mWeb twin is
 * `app/mweb/.../create-pod/VirtualMeetingFields.tsx`: same fields, same order,
 * same minimum-duration rule, MUI there and Tamagui here.
 */
export function VirtualMeetingFields({
  control,
  startDateTime,
  duration,
}: Readonly<{
  control: Control<CreatePodFormValues>;
  startDateTime: Date | null;
  duration: string | null;
}>) {
  const { t } = useTranslation();
  // Product names come from the shared list; only "Other" is copy.
  const platformOptions = meetingPlatformOptions(t('mweb.createPod.meetingPlatformOther'));

  return (
    <YStack gap={16}>
      <OnScreen name="venue">
        <SurfaceCard gap={14}>
          {/* Picked, not typed: the pod page decodes codes, so hand-typed text came
            back as "Google meet". mWeb renders the same list as a MUI select. */}
          <Controller
            control={control}
            name="meeting_platform"
            render={({ field, fieldState }) => (
              <ChipSelectField
                label={t('mweb.createPod.meetingPlatform')}
                required
                options={[...platformOptions]}
                value={field.value ?? ''}
                onChange={field.onChange}
                error={fieldState.error?.message}
                testID="meeting_platform"
              />
            )}
          />
          <FormTextField
            control={control}
            name="meeting_url"
            label={t('mweb.createPod.meetingLink')}
            required
          />
          <FormTextField
            control={control}
            name="meeting_notes"
            label={t('mweb.createPod.meetingNotes')}
            multiline
          />
        </SurfaceCard>
      </OnScreen>
      <OnScreen name="time">
        <PodScheduleFields control={control} startDateTime={startDateTime} duration={duration} />
      </OnScreen>
    </YStack>
  );
}
