import { useEffect, useRef } from 'react';
import { fireAndForget, logs } from '@duncit/logs';

import { useWaExtraction } from './extractionStore';

/** A finished extraction reads the open list again, once. */
export function useRefreshAfterExtraction(refresh: () => Promise<void>) {
  const finishedId = useWaExtraction((s) => s.finishedId);
  const seen = useRef(finishedId);
  useEffect(() => {
    if (!finishedId || finishedId === seen.current) return;
    seen.current = finishedId;
    fireAndForget(refresh(), logs.crmApp, 'crm-app/WhatsAppBrowser', 'refreshAfterExtraction');
  }, [finishedId, refresh]);
}
