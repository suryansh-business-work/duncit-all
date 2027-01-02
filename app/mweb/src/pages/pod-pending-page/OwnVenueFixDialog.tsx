import { useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Alert, Dialog, DialogActions, DialogContent, DialogTitle, Stack } from '@mui/material';
import { useForm } from 'react-hook-form';
import { DuncitButton } from '@duncit/buttons';
import {
  hostVenueFixDefaults,
  hostVenueFixInput,
  makeHostVenueFixSchema,
  type HostVenueFixValues,
} from '@duncit/forms/schemas';
import { newPlaceSessionToken, savedHostVenueValues, type SavedHostVenue } from '@duncit/utils';
import { requiredLabel } from '../../forms/components/requiredLabel';
import { useTranslation } from '../../i18n/useTranslation';
import MediaUrlsField from '../create-pod-page/create-pod/fields/MediaUrlsField';
import OwnVenuePlacePreview from '../create-pod-page/create-pod/own-venue/OwnVenuePlacePreview';
import OwnVenuePlaceSearch from '../create-pod-page/create-pod/own-venue/OwnVenuePlaceSearch';
import SavedVenuePicker from '../create-pod-page/create-pod/own-venue/SavedVenuePicker';
import { useHostVenueOptions } from '../create-pod-page/create-pod/own-venue/useHostVenueOptions';
import OwnVenueFixField from './OwnVenueFixField';
import { HOST_RESUBMIT_OWN_VENUE, type PodPendingHostVenue } from './queries';

interface Props {
  podId: string;
  venue: PodPendingHostVenue;
  onClose: () => void;
  onSent: () => void;
}

const DIRTY = { shouldDirty: true, shouldValidate: true } as const;

/** Send the pod to Duncit again: the same venue corrected, one of the host's
 * saved venues, or a new one found on Google or typed. Native twin. */
export default function OwnVenueFixDialog({ podId, venue, onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const options = useHostVenueOptions();
  const [session, setSession] = useState(newPlaceSessionToken);
  const [picked, setPicked] = useState('');
  const { control, handleSubmit, setValue, getValues, watch } = useForm<HostVenueFixValues>({
    resolver: zodResolver(makeHostVenueFixSchema(t)),
    defaultValues: hostVenueFixDefaults(venue),
  });
  const placeId = watch('own_venue_place_id');

  const fill = (saved: SavedHostVenue) => {
    const values = savedHostVenueValues(saved);
    (Object.keys(values) as (keyof typeof values)[]).forEach((name) => setValue(name, values[name], DIRTY));
    setPicked(saved.id);
    setSession(newPlaceSessionToken());
  };
  const pick = (id: string, typed: string) => {
    setValue('own_venue_place_id', id, DIRTY);
    // The name starts from the host's own words, never from Google's record.
    if (typed && !getValues('own_venue_name')) setValue('own_venue_name', typed, DIRTY);
  };
  const unlink = () => {
    setValue('own_venue_place_id', '', DIRTY);
    setSession(newPlaceSessionToken());
  };
  const [resubmit, { loading, error }] = useMutation<{ hostResubmitPod: { id: string } }>(HOST_RESUBMIT_OWN_VENUE);

  const send = handleSubmit(async (values) => {
    try {
      await resubmit({ variables: { pod_doc_id: podId, input: { host_venue: hostVenueFixInput(values) } } });
      onSent();
    } catch {
      // Shown below from the mutation's own error.
    }
  });

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" data-testid="own-venue-fix-dialog">
      <DialogTitle>{t('mweb.hostVenue.fix')}</DialogTitle>
      <DialogContent dividers>
        <Stack component="form" id="own-venue-fix-form" onSubmit={send} spacing={2} sx={{ pt: 0.5 }}>
          <SavedVenuePicker picked={picked} onPick={fill} />
          {options?.google_search_enabled && <OwnVenuePlaceSearch key={session} locationId="" sessionToken={session} onPick={pick} />}
          {placeId && <OwnVenuePlacePreview placeId={placeId} sessionToken={session} onRemove={unlink} />}
          <OwnVenueFixField control={control} name="own_venue_name" label={requiredLabel(t('mweb.createPod.ownVenue.name'), true)} />
          <OwnVenueFixField
            control={control}
            name="own_venue_address"
            label={requiredLabel(t('mweb.createPod.ownVenue.address'), !placeId)}
            multiline
            minRows={2}
            helperText={t('mweb.createPod.ownVenue.addressHint')}
          />
          <OwnVenueFixField control={control} name="own_venue_landmark" label={t('mweb.createPod.ownVenue.landmark')} />
          <MediaUrlsField
            value={watch('own_venue_images')}
            onChange={(text) => setValue('own_venue_images', text, { shouldDirty: true })}
            label={t('mweb.createPod.ownVenue.photos')}
            pickerTitle={t('mweb.createPod.ownVenue.photos')}
            required={false}
            deviceOnly
            maxImages={options?.max_images}
          />
          {error && (
            <Alert severity="error" data-testid="own-venue-fix-error">
              {error.message || t('mweb.hostVenue.sendFailed')}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <DuncitButton onClick={onClose} disabled={loading} data-testid="own-venue-fix-cancel">
          {t('mweb.common.cancel')}
        </DuncitButton>
        <DuncitButton type="submit" form="own-venue-fix-form" variant="contained" loading={loading} data-testid="own-venue-fix-send">
          {t('mweb.hostVenue.send')}
        </DuncitButton>
      </DialogActions>
    </Dialog>
  );
}
