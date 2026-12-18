import { useState } from 'react';
import { useApolloClient, useMutation } from '@apollo/client/react';
import { addVenueChannels, takenVenueChannels, type VenueChannelResult } from '@duncit/utils';
import type { FloorT } from '../common/copy';
import { smartErrorCode, smartErrorMessage } from '../common/errors';
import { useSmartHost } from '../common/host';
import { useSmartAction } from '../common/useSmartAction';
import { WEB_RECORDER_CHANNELS, WEB_SAVE_CAMERA } from './cameras.documents';
import { CAMERA_INPUT_DEFAULTS, toVenueCameraInputs, type AddCameraValues } from './forms/add-camera';

const FAILED = 'venueSmartCameras.common.saveFailed';

/** What was asked for several channels, kept to try the refused ones again, and how each went. */
interface Tried {
  values: AddCameraValues;
  results: readonly VenueChannelResult[];
}

/**
 * Saves what the add form holds. One camera is handed to `onOpen` by its id;
 * several recorder channels are added one after the other and answer
 * `tried.results`, reading first which ones the recorder already has, so
 * trying again never adds one twice.
 */
export function useAddCameras(t: FloorT, venueId: string, onOpen: (id: string) => void) {
  const client = useApolloClient();
  const { logger } = useSmartHost();
  const [save] = useMutation(WEB_SAVE_CAMERA);
  const { busy, error, run } = useSmartAction(t, FAILED, 'saveCamera');
  const [tried, setTried] = useState<Tried | null>(null);

  const add = async (values: AddCameraValues) => {
    const { single, channels } = toVenueCameraInputs(values, venueId, CAMERA_INPUT_DEFAULTS);
    if (single) {
      const saved = await run(() => save({ variables: { input: single } }));
      const id = saved?.data?.saveVenueCameraSource.id;
      if (id) onOpen(id);
      return;
    }
    await run(async () => {
      const { data } = await client.query({ query: WEB_RECORDER_CHANNELS, variables: { venue_id: venueId }, fetchPolicy: 'no-cache' });
      // Not knowing what is there is a failure, never "nothing is there".
      if (!data) throw new Error('venueSmart.recorderChannels.noData');
      const taken = takenVenueChannels(data.venueCameraSources.sources, values.host);
      const explain = (err: unknown) => {
        logger.warn('venue-smart', 'saveChannel', { code: smartErrorCode(err) });
        return smartErrorMessage(t, err, FAILED);
      };
      const results = await addVenueChannels(channels, taken, (input) => save({ variables: { input } }), explain);
      setTried({ values, results });
    });
  };

  return { add, tried, busy, error };
}
