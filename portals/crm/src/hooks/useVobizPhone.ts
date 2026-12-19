import { useCallback, useEffect, useRef, useState } from 'react';
import { useApolloClient } from '@apollo/client/react';
import { CRM_VOIP_HEARTBEAT_MS, CRM_VOIP_LOG_HEADER, crmVoipDestination, type CrmVoipError, type CrmVoipState } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';
import { CRM_VOIP_TOKEN, REPORT_CRM_VOIP_STATUS, type CrmVoipToken } from '../api/voip.gql';
import { createVobizClient, type VobizClient } from '../lib/vobizClient';
import { listenToVobiz } from './vobizEvents';

const SIGNED_IN: ReadonlySet<CrmVoipState> = new Set(['ready', 'calling', 'connected']);

/**
 * This browser as the agent's phone (in-app calling through Vobiz). While
 * `enabled`, it signs in with a short-lived token from the server, renews it
 * before it expires, signs in again when the network comes back, and tells the
 * server every few minutes that it is still there. `call` places the call the
 * server has already logged: only the lead's phone rings, and the agent talks
 * through this browser's microphone and speaker.
 */
export function useVobizPhone(enabled: boolean) {
  const apollo = useApolloClient();
  const [state, setState] = useState<CrmVoipState>('off');
  const [error, setError] = useState<CrmVoipError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const clientRef = useRef<VobizClient | null>(null);
  const stateRef = useRef<CrmVoipState>('off');

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const report = useCallback(
    (registered: boolean, reason?: string) =>
      fireAndForget(
        apollo.mutate({ mutation: REPORT_CRM_VOIP_STATUS, variables: { platform: 'WEB', registered, error: reason ?? null } }),
        logs.portal.crm,
        'useVobizPhone',
        'report'
      ),
    [apollo]
  );

  /** A fresh token, or null when the server refused one (the SDK then reports a failed sign-in). */
  const fetchToken = useCallback(async (): Promise<string | null> => {
    try {
      const res = await apollo.query<{ crmVoipToken: CrmVoipToken }>({ query: CRM_VOIP_TOKEN, fetchPolicy: 'network-only' });
      const token = res.data?.crmVoipToken;
      return token?.ok && token.token ? token.token : null;
    } catch (error_) {
      logs.portal.crm.warn('useVobizPhone', 'token', { error: error_ });
      return null;
    }
  }, [apollo]);

  useEffect(() => {
    if (!enabled) {
      setState('off');
      return undefined;
    }
    let alive = true;
    let client: VobizClient | null = null;
    const signIn = async () => {
      setState('registering');
      setError(null);
      const first = await fetchToken();
      if (!alive) return;
      if (!first) {
        setState('error');
        setError('TOKEN');
        return;
      }
      client = await createVobizClient();
      if (!alive) return;
      if (!client.webRTC()) {
        setState('error');
        setError('NOT_SUPPORTED');
        return;
      }
      listenToVobiz(client, { setState, setError, report });
      clientRef.current = client;
      let fresh = first;
      client.loginWithAccessTokenGenerator({
        // The first sign-in uses the token already fetched; every renewal asks for a new one.
        getAccessToken: () => (fresh ? Promise.resolve(fresh).finally(() => (fresh = '')) : fetchToken()),
      });
    };
    signIn().catch((error_: unknown) => {
      if (!alive) return;
      setState('error');
      setError('NOT_REGISTERED');
      logs.portal.crm.warn('useVobizPhone', 'signIn', { error: error_ });
    });
    const heartbeat = setInterval(() => report(SIGNED_IN.has(stateRef.current)), CRM_VOIP_HEARTBEAT_MS);
    // Back online after a drop: sign in again.
    const online = () => {
      if (!SIGNED_IN.has(stateRef.current)) setAttempt((n) => n + 1);
    };
    globalThis.addEventListener('online', online);
    return () => {
      alive = false;
      clearInterval(heartbeat);
      globalThis.removeEventListener('online', online);
      client?.logout();
      clientRef.current = null;
      report(false);
    };
  }, [enabled, attempt, fetchToken, report]);

  /** Place the logged call; false (with an error) when this browser is not signed in to calling. */
  const call = useCallback((logId: string, to: string): boolean => {
    const client = clientRef.current;
    if (!client || stateRef.current !== 'ready') {
      setError('NOT_REGISTERED');
      return false;
    }
    setError(null);
    const placed = client.call(crmVoipDestination(to), { [CRM_VOIP_LOG_HEADER]: logId });
    if (!placed) setError('FAILED');
    return placed;
  }, []);

  const mute = useCallback((on: boolean) => (on ? clientRef.current?.mute() : clientRef.current?.unmute()), []);
  const hangup = useCallback(() => clientRef.current?.hangup(), []);
  const setMic = useCallback((id: string) => clientRef.current?.audio.microphoneDevices.set(id), []);
  const setSpeaker = useCallback((id: string) => clientRef.current?.audio.speakerDevices.set(id), []);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { state, error, call, mute, hangup, setMic, setSpeaker, retry };
}

export type VobizPhone = ReturnType<typeof useVobizPhone>;
