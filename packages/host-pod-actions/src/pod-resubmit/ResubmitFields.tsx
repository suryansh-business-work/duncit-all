import { Controller, type UseFormReturn } from 'react-hook-form';
import { TextField } from '@mui/material';
import { POD_COVER_CROP_KEY } from '@duncit/utils';
import { useHostPodActionsConfig } from '../HostPodActionsProvider';
import type { ResubmitVenueOption } from '../types';
import ResubmitOfferSection from './ResubmitOfferSection';
import { VenueField } from './VenueSlotFields';
import type { PodResubmitValues } from './pod-resubmit.form';

interface Props {
  form: UseFormReturn<PodResubmitValues, unknown, PodResubmitValues>;
  venues: ResubmitVenueOption[];
  /** The fast mode: the pod's own details stay folded away. */
  folded: boolean;
  keepWindow?: { start: string; end: string };
}

/** The resubmit form's fields: the pod's details, then the venue and the new offer to it. */
export default function ResubmitFields({ form, venues, folded, keepWindow }: Readonly<Props>) {
  const { labels, renderMediaField } = useHostPodActionsConfig();
  const { register, control, setValue, formState: { errors } } = form;

  return (
    <>
      {!folded && (
        <>
          <TextField
            label={labels.fieldTitle}
            required
            fullWidth
            data-testid="pod-resubmit-title"
            {...register('pod_title')}
            error={!!errors.pod_title}
            helperText={errors.pod_title?.message}
          />
          <TextField
            label={labels.fieldDescription}
            required
            fullWidth
            multiline
            minRows={4}
            data-testid="pod-resubmit-description"
            {...register('pod_description')}
            error={!!errors.pod_description}
            helperText={errors.pod_description?.message}
          />
        </>
      )}
      <Controller
        control={control}
        name="venue_id"
        render={({ field, fieldState }) => (
          <VenueField
            venues={venues}
            value={field.value}
            error={fieldState.error?.message}
            onChange={(next) => {
              field.onChange(next);
              // The window and the space belonged to the venue the host moved away from.
              setValue('offer_start', '');
              setValue('offer_end', '');
              setValue('space_label', '');
            }}
          />
        )}
      />
      <ResubmitOfferSection form={form} folded={folded} keepWindow={keepWindow} />
      {!folded && (
        <Controller
          control={control}
          name="media_text"
          render={({ field, fieldState }) =>
            renderMediaField({
              value: field.value,
              onChange: field.onChange,
              error: fieldState.error?.message,
              label: labels.fieldMedia,
              cropKey: POD_COVER_CROP_KEY,
            })
          }
        />
      )}
    </>
  );
}
