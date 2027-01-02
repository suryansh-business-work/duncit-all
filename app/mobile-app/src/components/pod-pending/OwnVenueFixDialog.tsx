import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { Text, YStack } from 'tamagui';
import {
  hostVenueFixDefaults,
  hostVenueFixInput,
  makeHostVenueFixSchema,
  type HostVenueFixValues,
} from '@duncit/forms/schemas';
import { logs } from '@duncit/logs';
import { newPlaceSessionToken, savedHostVenueValues, type SavedHostVenue } from '@duncit/utils';

import { MediaUploadField } from '@/components/create-pod/MediaUploadField';
import { OwnVenuePlacePreview } from '@/components/create-pod/own-venue/OwnVenuePlacePreview';
import { OwnVenuePlaceSearch } from '@/components/create-pod/own-venue/OwnVenuePlaceSearch';
import { SavedVenuePicker } from '@/components/create-pod/own-venue/SavedVenuePicker';
import { DuncitButton } from '@/components/DuncitButton';
import { DuncitDialog } from '@/components/DuncitDialog';
import { FormTextField } from '@/components/FormTextField';
import { HostResubmitOwnVenueDocument } from '@/graphql/pod-pending';
import { useHostVenueOptions } from '@/hooks/useHostVenueOptions';
import type { PodPendingView } from '@/hooks/usePodPendingView';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

interface Props {
  podId: string;
  venue: NonNullable<PodPendingView['pod']['host_venue']>;
  onClose: () => void;
  onSent: () => void;
}

const DIRTY = { shouldDirty: true, shouldValidate: true } as const;

/** Send the pod to Duncit again: the same venue corrected, one of the host's
 * saved venues, or a new one found on Google or typed. mWeb twin. */
export function OwnVenueFixDialog({ podId, venue, onClose, onSent }: Readonly<Props>) {
  const { t } = useTranslation();
  const options = useHostVenueOptions(true);
  const [session, setSession] = useState(newPlaceSessionToken);
  const [picked, setPicked] = useState('');
  const { control, handleSubmit, formState, setValue, getValues, watch } =
    useForm<HostVenueFixValues>({
      resolver: zodResolver(makeHostVenueFixSchema(t)),
      defaultValues: hostVenueFixDefaults(venue),
    });
  const placeId = watch('own_venue_place_id');

  const fill = (saved: SavedHostVenue) => {
    const values = savedHostVenueValues(saved);
    (Object.keys(values) as (keyof typeof values)[]).forEach((name) =>
      setValue(name, values[name], DIRTY),
    );
    setPicked(saved.id);
    setSession(newPlaceSessionToken());
  };
  const pick = (id: string, typed: string) => {
    setValue('own_venue_place_id', id, DIRTY);
    // The name starts from the host's own words, never from Google's record.
    if (!getValues('own_venue_name')) setValue('own_venue_name', typed, DIRTY);
  };
  const unlink = () => {
    setValue('own_venue_place_id', '', DIRTY);
    setSession(newPlaceSessionToken());
  };
  const [error, setError] = useState('');

  const send = handleSubmit(async (values) => {
    setError('');
    try {
      await graphqlRequest(
        HostResubmitOwnVenueDocument,
        { pod_doc_id: podId, input: { host_venue: hostVenueFixInput(values) } },
        { auth: true },
      );
      onSent();
    } catch (err) {
      logs.mobileApp.warn('OwnVenueFixDialog', 'resubmit', { error: err });
      setError(toErrorMessage(err, t('mweb.hostVenue.sendFailed')));
    }
  });

  return (
    <DuncitDialog
      open
      onClose={onClose}
      testID="own-venue-fix-dialog"
      title={t('mweb.hostVenue.fix')}
      closeLabel={t('mweb.common.cancel')}
      variant="sheet"
      footer={
        <DuncitButton
          testID="own-venue-fix-send"
          label={t('mweb.hostVenue.send')}
          loading={formState.isSubmitting}
          onPress={() => fireAndForget(send())}
          fullWidth
        />
      }
    >
      <YStack gap={14}>
        <SavedVenuePicker picked={picked} onPick={fill} />
        {options?.google_search_enabled ? (
          <OwnVenuePlaceSearch key={session} locationId="" sessionToken={session} onPick={pick} />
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
        {error ? (
          <Text testID="own-venue-fix-error" role="alert" fontSize={13} color="$danger">
            {error}
          </Text>
        ) : null}
      </YStack>
    </DuncitDialog>
  );
}
