import { useState } from 'react';
import { logs } from '@duncit/logs';
import { toVenueCameraInputs } from '@duncit/forms/schemas';
import { addVenueChannels, takenVenueChannels, type VenueChannelResult } from '@duncit/utils';

import type { SaveVenueCameraSourceInput } from '@/generated/graphql/graphql';
import { useTranslation } from '@/hooks/useTranslation';
import { graphqlRequest } from '@/services/graphql.client';
import { errorCode, toErrorMessage } from '@/utils/errors';
import { rememberCameraSignIn } from '@/venueSmart/cameras/cameraSignIn';

import { useVenueSmartAction } from '../devices/useVenueSmartAction';
import { CAMERA_INPUT_DEFAULTS, type AddCameraValues } from './cameraCopy';
import { SaveVenueSmartCameraDocument, VenueSmartRecorderChannelsDocument } from './queries';

const save = async (input: SaveVenueCameraSourceInput) =>
  (await graphqlRequest(SaveVenueSmartCameraDocument, { input }, { auth: true }))
    .saveVenueCameraSource.id;

/**
 * Saves what the add form holds. One camera answers its id; several recorder
 * channels are added one after the other and answer `results`, reading first
 * which ones the recorder already has, so trying again never adds one twice.
 * The sign-in is kept on this phone first (Venue Studio); no camera's input
 * ever carries it.
 */
export function useAddCameras(venueId: string) {
  const { t } = useTranslation();
  const failed = t('venueSmartCameras.common.saveFailed');
  const { busy, error, run } = useVenueSmartAction('saveCamera', failed);
  const [results, setResults] = useState<readonly VenueChannelResult[] | null>(null);

  const add = (values: AddCameraValues) =>
    run(async () => {
      if (!(await rememberCameraSignIn(values))) {
        throw new Error(t('venueSmartCameras.cameras.form.signInNotKept'));
      }
      const { single, channels } = toVenueCameraInputs(values, venueId, CAMERA_INPUT_DEFAULTS);
      if (single) return save(single);
      const saved = await graphqlRequest(
        VenueSmartRecorderChannelsDocument,
        { venue_id: venueId },
        { auth: true },
      );
      const taken = takenVenueChannels(saved.venueCameraSources.sources, values.host);
      const explain = (err: unknown) => {
        logs.mobileApp.warn('venue-smart', 'saveChannel', { code: errorCode(err) });
        return toErrorMessage(err, failed);
      };
      setResults(await addVenueChannels(channels, taken, save, explain));
      return null;
    });

  return { add, results, busy, error };
}
