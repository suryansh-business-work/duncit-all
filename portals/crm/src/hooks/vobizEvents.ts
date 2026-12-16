import { crmVoipErrorFromCause, type CrmVoipError, type CrmVoipState } from '@duncit/utils';
import { VOBIZ_EVENTS, type VobizClient } from '../lib/vobizClient';

export interface VobizEventSink {
  setState: (state: CrmVoipState) => void;
  setError: (error: CrmVoipError | null) => void;
  /** Tell the server whether this browser is signed in to calling (the Tech portal shows it). */
  report: (registered: boolean, reason?: string) => void;
}

/** Disconnects the SDK makes on purpose; anything else is the network. */
const PLANNED_DISCONNECTS = new Set(['Logout', 'Relogin']);

interface ConnectionInfo {
  state?: string;
  reason?: string;
}
interface MediaInfo {
  status?: string;
  error?: string;
}

/** Turns the SDK's events into the phone's state, error and the presence report. */
export function listenToVobiz(client: VobizClient, sink: VobizEventSink): void {
  const { setState, setError, report } = sink;
  client.on(VOBIZ_EVENTS.login, () => {
    setState('ready');
    setError(null);
    report(true);
  });
  client.on(VOBIZ_EVENTS.loginFailed, (cause) => {
    const error = crmVoipErrorFromCause(cause);
    setState('error');
    setError(error === 'FAILED' ? 'NOT_REGISTERED' : error);
    report(false, String(cause));
  });
  client.on(VOBIZ_EVENTS.connection, (info) => {
    const { state, reason = '' } = (info ?? {}) as ConnectionInfo;
    if (state !== 'disconnected' || PLANNED_DISCONNECTS.has(reason)) return;
    setState('error');
    setError('NETWORK');
    report(false, reason);
  });
  client.on(VOBIZ_EVENTS.calling, () => setState('calling'));
  client.on(VOBIZ_EVENTS.answered, () => setState('connected'));
  client.on(VOBIZ_EVENTS.failed, (cause) => {
    setState('ready');
    setError(crmVoipErrorFromCause(cause));
  });
  client.on(VOBIZ_EVENTS.terminated, () => setState('ready'));
  client.on(VOBIZ_EVENTS.media, (info) => {
    const { status, error } = (info ?? {}) as MediaInfo;
    if (status === 'failure') setError(crmVoipErrorFromCause(error));
  });
  client.on(VOBIZ_EVENTS.permissionDenied, (cause) => setError(crmVoipErrorFromCause(cause)));
  client.on(VOBIZ_EVENTS.notSupported, () => {
    setState('error');
    setError('NOT_SUPPORTED');
  });
}
