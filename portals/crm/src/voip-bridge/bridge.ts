import {
  CRM_VOIP_LOG_HEADER,
  crmVoipDestination,
  parseCrmVoipBridgeCommand,
  type CrmVoipBridgeEvent,
} from '@duncit/utils';
import type { VobizClient } from '../lib/vobizClient';
import { listenToVobiz, type VobizEventSink } from '../hooks/vobizEvents';

export interface VoipBridgeDeps {
  /** Tell the app something (the WebView's postMessage). */
  post: (event: CrmVoipBridgeEvent) => void;
  createClient: () => Promise<VobizClient>;
}

/**
 * The Duncit CRM app's calling page: the Vobiz browser SDK, driven by the
 * app's commands, reporting back through the same events the CRM web reads.
 * The app holds the token (it signs in to the CRM); the page asks for a fresh
 * one each time the SDK renews.
 */
export function createVoipBridge({ post, createClient }: VoipBridgeDeps) {
  let client: VobizClient | null = null;
  let firstToken: string | null = null;
  let tokenWaiter: ((token: string | null) => void) | null = null;

  const sink: VobizEventSink = {
    setState: (state) => post({ type: 'state', state }),
    setError: (error) => post({ type: 'error', error }),
    report: (registered, reason) => post({ type: 'report', registered, reason: reason ?? null }),
  };

  const askForToken = () =>
    new Promise<string | null>((resolve) => {
      tokenWaiter = resolve;
      post({ type: 'needToken' });
    });

  const fail = (error: 'NOT_SUPPORTED' | 'NOT_REGISTERED') => {
    sink.setState('error');
    sink.setError(error);
  };

  const login = async (token: string) => {
    client?.logout();
    client = null;
    sink.setState('registering');
    sink.setError(null);
    try {
      const next = await createClient();
      if (!next.webRTC()) return fail('NOT_SUPPORTED');
      listenToVobiz(next, sink);
      client = next;
      firstToken = token;
      next.loginWithAccessTokenGenerator({
        // The first sign-in uses the token the app sent; every renewal asks the app for a new one.
        getAccessToken: () => {
          const ready = firstToken;
          firstToken = null;
          return ready ? Promise.resolve(ready) : askForToken();
        },
      });
    } catch {
      fail('NOT_REGISTERED');
    }
  };

  const call = (logId: string, to: string) => {
    const placed = client?.call(crmVoipDestination(to), { [CRM_VOIP_LOG_HEADER]: logId }) ?? false;
    post({ type: 'placed', ok: placed });
    if (!placed) sink.setError(client ? 'FAILED' : 'NOT_REGISTERED');
  };

  /** Run one command from the app; anything malformed is ignored. */
  return async (raw: unknown): Promise<void> => {
    const command = parseCrmVoipBridgeCommand(raw);
    switch (command?.type) {
      case 'login':
        return login(command.token);
      case 'token':
        tokenWaiter?.(command.token);
        tokenWaiter = null;
        return;
      case 'call':
        return call(command.logId, command.to);
      case 'mute':
        if (command.on) client?.mute();
        else client?.unmute();
        return;
      case 'hangup':
        client?.hangup();
        return;
      case 'logout':
        client?.logout();
        client = null;
        sink.setState('off');
        return;
      default:
        return;
    }
  };
}
