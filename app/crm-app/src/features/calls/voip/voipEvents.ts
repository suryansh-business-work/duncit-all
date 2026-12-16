import { Platform } from 'react-native';
import { fireAndForget, logs } from '@duncit/logs';
import type { CrmVoipBridgeCommand, CrmVoipBridgeEvent } from '@duncit/utils';

import { CrmAppReportVoipStatusDocument, CrmAppVoipTokenDocument } from '@/graphql/voip';
import { gqlRequest } from '@/services/graphql.client';
import { useVoipStore } from './voipStore';

const SCOPE = 'crm-app/voip';

type Send = (command: CrmVoipBridgeCommand) => void;

/** The platform the Tech portal lists this phone under. */
export const voipPlatform = (): 'ANDROID' | 'IOS' => (Platform.OS === 'ios' ? 'IOS' : 'ANDROID');

/** A fresh calling token for the signed-in agent, or null when the server refused one. */
export async function fetchVoipToken(): Promise<string | null> {
  try {
    const { crmVoipToken: token } = await gqlRequest(CrmAppVoipTokenDocument, {});
    return token.ok && token.token ? token.token : null;
  } catch (error) {
    logs.crmApp.warn(SCOPE, 'token', { error });
    return null;
  }
}

/** Tell the server whether this phone is signed in to calling (the Tech portal's Agents tab). */
export const reportVoip = (registered: boolean, reason: string | null = null) =>
  fireAndForget(
    gqlRequest(CrmAppReportVoipStatusDocument, {
      platform: voipPlatform(),
      registered,
      error: reason,
    }),
    logs.crmApp,
    SCOPE,
    'report',
  );

/** Sign the calling page in with a fresh token; no token is a TOKEN error the agent can retry. */
export async function signInToVoip(send: Send): Promise<void> {
  useVoipStore.setState({ state: 'registering', error: null });
  const token = await fetchVoipToken();
  if (useVoipStore.getState().send !== send) return;
  if (token) send({ type: 'login', token });
  else useVoipStore.setState({ state: 'error', error: 'TOKEN' });
}

/** One event from the calling page, folded into the store (or answered). */
export async function handleVoipEvent(event: CrmVoipBridgeEvent, send: Send): Promise<void> {
  switch (event.type) {
    case 'loaded':
      return signInToVoip(send);
    case 'needToken':
      send({ type: 'token', token: await fetchVoipToken() });
      return;
    case 'state':
      useVoipStore.setState({ state: event.state });
      return;
    case 'error':
      useVoipStore.setState({ error: event.error });
      return;
    case 'report':
      reportVoip(event.registered, event.reason);
      return;
    case 'online':
      // Back online after calling dropped: sign in again.
      if (useVoipStore.getState().state === 'error') useVoipStore.getState().retry();
      return;
    case 'placed':
      // A call the SDK would not place is followed by its error event.
      return;
  }
}
