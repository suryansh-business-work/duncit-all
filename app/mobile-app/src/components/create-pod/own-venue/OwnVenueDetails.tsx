import { Controller } from 'react-hook-form';
import { YStack } from 'tamagui';

import { FormTextField } from '@/components/FormTextField';
import type { HostVenueOptions } from '@/hooks/useHostVenueOptions';
import { useTranslation } from '@/hooks/useTranslation';
import { MediaUploadField } from '../MediaUploadField';
import type { CreatePodForm } from '../create-pod.types';
import { OwnVenuePlacePreview } from './OwnVenuePlacePreview';
import { OwnVenuePlaceSearch } from './OwnVenuePlaceSearch';

const DIRTY = { shouldDirty: true, shouldValidate: true } as const;

interface Props {
  form: CreatePodForm;
  options: HostVenueOptions | null;
  /** One Google billing session: the searches and the pick that ends them. */
  session: string;
  onNewSession: () => void;
}

/** The venue itself: found on Google or typed, with the host's own photos. mWeb twin. */
export function OwnVenueDetails({ form, options, session, onNewSession }: Readonly<Props>) {
  const { t } = useTranslation();
  const { control, watch, setValue } = form;
  const placeId = watch('own_venue_place_id');

  const pick = (id: string, typed: string) => {
    setValue('own_venue_place_id', id, DIRTY);
    // The name starts from the host's own words, never from Google's record.
    if (!form.getValues('own_venue_name')) setValue('own_venue_name', typed, DIRTY);
  };
  const unlink = () => {
    setValue('own_venue_place_id', '', DIRTY);
    onNewSession();
  };

  return (
    <YStack gap={14}>
      {options?.google_search_enabled ? (
        <OwnVenuePlaceSearch
          key={session}
          locationId={watch('location_id')}
          sessionToken={session}
          onPick={pick}
        />
      ) : null}
      {placeId ? (
        <OwnVenuePlacePreview placeId={placeId} sessionToken={session} onRemove={unlink} />
      ) : null}
      <FormTextField
        control={control}
        name="own_venue_name"
        label={t('mweb.createPod.ownVenue.name')}
        required
      />
      <FormTextField
        control={control}
        name="own_venue_address"
        label={t('mweb.createPod.ownVenue.address')}
        required={!placeId}
        hint={t('mweb.createPod.ownVenue.addressHint')}
        multiline
      />
      <FormTextField
        control={control}
        name="own_venue_landmark"
        label={t('mweb.createPod.ownVenue.landmark')}
      />
      <Controller
        control={control}
        name="own_venue_images"
        render={({ field }) => (
          <MediaUploadField
            value={field.value}
            onChange={field.onChange}
            label={t('mweb.createPod.ownVenue.photos')}
            pickerTitle={t('mweb.createPod.ownVenue.photos')}
            deviceOnly
            maxImages={options?.max_images}
          />
        )}
      />
    </YStack>
  );
}
