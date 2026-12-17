import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';
import { VENUE_SMART_FLAGS } from '@duncit/utils';

import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useTranslation } from '@/hooks/useTranslation';
import { errorCode, toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

import { useVenueSmartFlags } from '../../shared/useVenueSmartFlags';
import { POS_LOG } from '../posErrors';
import { VsPosSyncOfflineDocument } from '../posOps';
import { usePosRequest, type PosRequest } from '../usePosRequest';
import { dismissRefused, nextBatch, settleSales } from './offlineBox';
import { getOfflineBox, updateOfflineBox, useOfflineBox } from './offlineStore';

/** How often waiting sales are tried again while the phone is online. */
export const SYNC_EVERY_MS = 15_000;

/** Whether offline sales are switched on here, and whether this phone has no internet right now. */
export interface OfflineMode {
  enabled: boolean;
  offline: boolean;
}

export function useOfflineMode(): OfflineMode {
  const isOn = useVenueSmartFlags();
  const { isOffline } = useNetworkStatus();
  const enabled = isOn(VENUE_SMART_FLAGS.POS_OFFLINE);
  return { enabled, offline: enabled && isOffline };
}

/**
 * Sends every waiting sale, a register's batch at a time, oldest first. Each
 * answered sale leaves the queue (a refused one with its reason); a batch the
 * server answered without settling anything stops the run, so it never loops.
 */
export async function sendQueued(venueId: string, request: PosRequest): Promise<void> {
  for (let batch = nextBatch(getOfflineBox(venueId)); batch;) {
    const before = getOfflineBox(venueId).sales.length;
    const data = await request(VsPosSyncOfflineDocument, { input: batch });
    const after = await updateOfflineBox(venueId, (box) =>
      settleSales(box, data.syncVenuePosOfflineSales),
    );
    batch = after.sales.length < before ? nextBatch(after) : null;
  }
}

/**
 * The venue's offline sales: the box, how many wait, and the sync that sends
 * them as soon as the phone is online and every 15 s while some still wait.
 * A sync that fails keeps every sale (same op ids next time) and says why.
 */
export function useOfflineSync(venueId: string, mode: OfflineMode) {
  const { t } = useTranslation();
  const request = usePosRequest();
  const { box } = useOfflineBox(venueId, mode.enabled);
  const [problem, setProblem] = useState<string | null>(null);
  const sending = useRef(false);

  const send = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    try {
      await sendQueued(venueId, request);
      setProblem(null);
    } catch (error: unknown) {
      logs.mobileApp.warn(POS_LOG, 'offlineSync', { code: errorCode(error) });
      setProblem(toErrorMessage(error, t('venueSmartPos.offline.syncFailed')));
    } finally {
      sending.current = false;
    }
  }, [request, t, venueId]);

  const pending = box.sales.length;
  const canSend = mode.enabled && !mode.offline && pending > 0;
  useEffect(() => {
    if (!canSend) return;
    fireAndForget(send());
    const timer = setInterval(() => fireAndForget(send()), SYNC_EVERY_MS);
    return () => clearInterval(timer);
  }, [canSend, send]);

  const dismiss = useCallback(
    () => fireAndForget(updateOfflineBox(venueId, dismissRefused)),
    [venueId],
  );
  return { box, pending, problem, dismiss };
}

export type OfflineSync = ReturnType<typeof useOfflineSync>;
