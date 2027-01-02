import { Stack } from '@mui/material';
import { requiredLabel } from '../../../../forms/components/requiredLabel';
import { useTranslation } from '../../../../i18n/useTranslation';
import MediaUrlsField from '../fields/MediaUrlsField';
import type { CreatePodForm } from '../create-pod.types';
import OwnVenuePlacePreview from './OwnVenuePlacePreview';
import OwnVenuePlaceSearch from './OwnVenuePlaceSearch';
import OwnVenueTextField from './OwnVenueTextField';
import type { HostVenueOptions } from './queries';

const DIRTY = { shouldDirty: true, shouldValidate: true } as const;

interface Props {
  form: CreatePodForm;
  options: HostVenueOptions | null;
  /** One Google billing session: the searches and the pick that ends them. */
  session: string;
  onNewSession: () => void;
}

/** The venue itself: found on Google or typed, with the host's own photos. */
export default function OwnVenueDetails({ form, options, session, onNewSession }: Readonly<Props>) {
  const { t } = useTranslation();
  const { watch, setValue } = form;
  const placeId = watch('own_venue_place_id');

  const pick = (id: string, typed: string) => {
    setValue('own_venue_place_id', id, DIRTY);
    // The name starts from the host's own words, never from Google's record.
    if (typed && !form.getValues('own_venue_name')) setValue('own_venue_name', typed, DIRTY);
  };
  const unlink = () => {
    setValue('own_venue_place_id', '', DIRTY);
    onNewSession();
  };

  return (
    <Stack spacing={2}>
      {options?.google_search_enabled ? (
        <OwnVenuePlaceSearch key={session} locationId={watch('location_id')} sessionToken={session} onPick={pick} />
      ) : null}
      {placeId ? <OwnVenuePlacePreview placeId={placeId} sessionToken={session} onRemove={unlink} /> : null}
      <OwnVenueTextField form={form} name="own_venue_name" label={requiredLabel(t('mweb.createPod.ownVenue.name'), true)} />
      <OwnVenueTextField
        form={form}
        name="own_venue_address"
        label={requiredLabel(t('mweb.createPod.ownVenue.address'), !placeId)}
        multiline
        minRows={2}
        helperText={t('mweb.createPod.ownVenue.addressHint')}
      />
      <OwnVenueTextField form={form} name="own_venue_landmark" label={t('mweb.createPod.ownVenue.landmark')} />
      <MediaUrlsField
        value={watch('own_venue_images')}
        onChange={(text) => setValue('own_venue_images', text, { shouldDirty: true })}
        label={t('mweb.createPod.ownVenue.photos')}
        pickerTitle={t('mweb.createPod.ownVenue.photos')}
        required={false}
        deviceOnly
        maxImages={options?.max_images}
      />
    </Stack>
  );
}
