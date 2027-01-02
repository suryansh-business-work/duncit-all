import { Controller } from 'react-hook-form';
import { MenuItem, Stack, TextField } from '@mui/material';
import { meetingPlatformOptions } from '@duncit/utils';
import { requiredLabel } from '../../../forms/components/requiredLabel';
import { useTranslation } from '../../../i18n/useTranslation';
import { SURFACE_SX } from '../../../theme';
import type { CreatePodForm } from './create-pod.types';
import OnScreen from './ScreenGate';
import PodScheduleFields from './PodScheduleFields';

/** Virtual-pod branch of Step 3: meeting platform/link/notes + start/end pickers.
 * The schedule is entered by hand since there is no venue calendar to book. */
export default function VirtualMeetingFields({ form }: Readonly<{ form: CreatePodForm }>) {
  const {
    control,
    register,
    formState: { errors },
  } = form;
  const { t } = useTranslation();
  // Product names come from the shared list; only "Other" is copy.
  const platformOptions = meetingPlatformOptions(t('mweb.createPod.meetingPlatformOther'));

  return (
    <Stack spacing={2}>
      <OnScreen name="venue">
        <Stack spacing={2} sx={{ ...SURFACE_SX, p: 2 }}>
          {/* A picked code, not typed text. The pod page only decodes the codes, so
              a hand-typed "Google Meet" used to come back as "Google meet". */}
          <Controller
            control={control}
            name="meeting_platform"
            render={({ field }) => (
              <TextField
                data-testid="meeting_platform"
                select
                label={requiredLabel(t('mweb.createPod.meetingPlatform'), true)}
                fullWidth
                value={field.value ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                error={!!errors.meeting_platform}
                helperText={errors.meeting_platform?.message}
              >
                {platformOptions.map((option) => (
                  <MenuItem key={option.value} value={option.value}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            )}
          />
          <TextField
            data-testid="meeting_url"
            label={requiredLabel(t('mweb.createPod.meetingLink'), true)}
            fullWidth
            slotProps={{ htmlInput: { 'data-testid': 'meeting_url-input' } }}
            {...register('meeting_url')}
            error={!!errors.meeting_url}
            helperText={errors.meeting_url?.message}
          />
          <TextField
            data-testid="meeting_notes"
            label={t('mweb.createPod.meetingNotes')}
            fullWidth
            multiline
            minRows={2}
            slotProps={{ htmlInput: { 'data-testid': 'meeting_notes-input' } }}
            {...register('meeting_notes')}
          />
        </Stack>
      </OnScreen>
      <OnScreen name="time">
        <PodScheduleFields form={form} />
      </OnScreen>
    </Stack>
  );
}
