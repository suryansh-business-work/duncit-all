import { useEffect, useRef } from 'react';
import { notify } from '@duncit/dialogs';
import { useReputationCopy } from './copy';
import { googleReturnNotice } from './reputation.rules';

/** What Google's sign-in said on its way back: `?google=connected|failed|cancelled`, and the server's reason on a failure. */
export interface GoogleReturn {
  result: string | null;
  error: string | null;
  /** The host drops both from its URL, so a reload does not say it again. Keep the object stable (memoised). */
  onSeen: () => void;
}

/** Says how the Google sign-in went, then lets the host clear it from its URL. */
export function useGoogleReturn(googleReturn: GoogleReturn | undefined): void {
  const { t } = useReputationCopy();
  // The words arrive from the server after the first paint, which hands the
  // effect a new `t`: one answer from Google is still said, and cleared, once.
  const said = useRef<GoogleReturn | null>(null);
  useEffect(() => {
    if (!googleReturn?.result || said.current === googleReturn) return;
    said.current = googleReturn;
    const notice = googleReturnNotice(t, googleReturn.result, googleReturn.error);
    if (notice) notify(notice.text, notice.severity);
    googleReturn.onSeen();
  }, [googleReturn, t]);
}
