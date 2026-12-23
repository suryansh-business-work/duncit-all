import { useEffect, useState } from 'react';
import { useMutation } from '@apollo/client/react';
import { useSearchParams } from 'react-router';
import { notify } from '@duncit/dialogs';
import { useTranslation } from '@duncit/app-settings';
import { parseApiError } from '@duncit/utils';
import { WARMUP_CONNECT_URL } from './queries';

/**
 * "Connect Gmail" for the warm-up pool, and what Google's round trip reports.
 *
 * The OAuth callback comes back as a browser navigation, so the outcome is in
 * the query string (`connected` or `error`). A success is a toast; a failure is
 * held on the page until it is dismissed, because nothing else records it.
 * Only those two parameters are cleared: the tab stays where it is.
 */
export function useWarmupConnect(onConnected: () => void) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [connectError, setConnectError] = useState('');
  const [connectUrl, { loading: connecting }] = useMutation<{ emailWarmupConnectUrl: string }>(WARMUP_CONNECT_URL);

  const connected = params.get('connected');
  const failure = params.get('error');

  useEffect(() => {
    if (!connected && !failure) return;
    if (connected) {
      notify(t('emailWarmup.connect.connected', { vars: { email: connected } }), 'success');
      onConnected();
    } else if (failure === 'access_denied') {
      notify(t('emailWarmup.connect.cancelled'), 'info');
    } else {
      setConnectError(String(failure));
    }
    const next = new URLSearchParams(params);
    next.delete('connected');
    next.delete('error');
    setParams(next, { replace: true });
    // A one-shot read of the landing URL; re-running on every render would toast again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, failure]);

  const startConnect = async () => {
    try {
      const { data } = await connectUrl();
      if (data?.emailWarmupConnectUrl) globalThis.location.assign(data.emailWarmupConnectUrl);
    } catch (err) {
      notify(parseApiError(err), 'error');
    }
  };

  return { startConnect, connecting, connectError, clearConnectError: () => setConnectError('') };
}
