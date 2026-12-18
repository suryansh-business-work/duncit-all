import { useEffect } from 'react';
import { logs } from '@duncit/logs';

import { errorCode } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

import { POS_LOG } from '../posErrors';
import { VsPosMenuDocument } from '../queries';
import { usePosRequest } from '../usePosRequest';
import { keepTill } from './offlineBox';
import { updateOfflineBox } from './offlineStore';
import type { OfflineMode } from './useOfflineSync';

/**
 * While a till's shift is open and the phone is online, keeps the till and
 * the venue's menu on the phone, so cash sales can still be rung up if the
 * internet drops. Read once per open till; a failure is logged and the last
 * saved menu stays.
 */
export function useKeepTill(
  venueId: string,
  register: { id: string; name: string },
  mode: OfflineMode,
): void {
  const request = usePosRequest();
  const online = mode.enabled && !mode.offline;
  const { id, name } = register;
  useEffect(() => {
    if (!online) return;
    const keep = async () => {
      const { venuePosMenu } = await request(VsPosMenuDocument, { venue_id: venueId });
      await updateOfflineBox(venueId, (box) =>
        keepTill(box, { register_id: id, register_name: name, menu: venuePosMenu }),
      );
    };
    fireAndForget(
      keep().catch((error: unknown) => {
        logs.mobileApp.warn(POS_LOG, 'offlineKeepTill', { code: errorCode(error) });
      }),
    );
  }, [id, name, online, request, venueId]);
}
