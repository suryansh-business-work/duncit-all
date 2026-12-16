import { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';
import {
  CRM_VOIP_BRIDGE_PATH,
  CRM_VOIP_HEARTBEAT_MS,
  parseCrmVoipBridgeEvent,
  type CrmVoipBridgeCommand,
  type CrmVoipState,
} from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { config } from '@/constants/config';
import { useInAppCallService } from '@/features/calls/voip/useInAppCallService';
import { handleVoipEvent, reportVoip, signInToVoip } from '@/features/calls/voip/voipEvents';
import { useVoipStore } from '@/features/calls/voip/voipStore';
import { CrmAppInAppCallingDocument } from '@/graphql/voip';
import { useGqlQuery } from '@/hooks/useGqlQuery';
import { useAuthStore } from '@/stores/auth.store';

const SCOPE = 'crm-app/VoipBridge';
const PAGE = `${config.portalUrl}${CRM_VOIP_BRIDGE_PATH}`;
const SIGNED_IN: ReadonlySet<CrmVoipState> = new Set(['ready', 'calling', 'connected']);

/** A command as the page runs it (WebView injectJavaScript). */
const script = (command: CrmVoipBridgeCommand) =>
  `window.duncitVoip&&window.duncitVoip(${JSON.stringify(command)});true;`;

/** The calling page, hidden: the Vobiz browser SDK the CRM web uses, driven by the app. */
function VoipPage() {
  const page = useRef<WebView>(null);
  const attempt = useVoipStore((s) => s.attempt);
  useInAppCallService();

  const send = useCallback((command: CrmVoipBridgeCommand) => {
    page.current?.injectJavaScript(script(command));
  }, []);

  useEffect(() => {
    // Kept for the sign-out below: the ref is already cleared when this cleans up.
    const view = page.current;
    useVoipStore.setState({ available: true, send });
    const heartbeat = setInterval(
      () => reportVoip(SIGNED_IN.has(useVoipStore.getState().state)),
      CRM_VOIP_HEARTBEAT_MS,
    );
    return () => {
      clearInterval(heartbeat);
      view?.injectJavaScript(script({ type: 'logout' }));
      reportVoip(false);
      useVoipStore.getState().reset();
    };
  }, [send]);

  // Try again (or back online): a fresh token and a new sign-in.
  useEffect(() => {
    if (attempt > 0) fireAndForget(signInToVoip(send), logs.crmApp, SCOPE, 'retry');
  }, [attempt, send]);

  const onMessage = (message: WebViewMessageEvent) => {
    const event = parseCrmVoipBridgeEvent(message.nativeEvent.data);
    if (event) fireAndForget(handleVoipEvent(event, send), logs.crmApp, SCOPE, event.type);
  };

  return (
    <View
      style={styles.hidden}
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <WebView
        ref={page}
        source={{ uri: PAGE }}
        originWhitelist={[config.portalUrl]}
        onMessage={onMessage}
        onError={() => useVoipStore.setState({ state: 'error', error: 'NOT_REGISTERED' })}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        mediaCapturePermissionGrantType="grant"
        testID="voip-bridge"
      />
    </View>
  );
}

/**
 * Talking from the app (in-app calling): while the agent is signed in and the
 * server offers it, the calling page runs hidden and stays signed in to
 * Vobiz. An older server, or one without in-app calling, leaves the phone
 * bridge as the only way to call.
 */
export function VoipBridge() {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const { data } = useGqlQuery(CrmAppInAppCallingDocument, {}, { skip: !signedIn });
  return signedIn && data?.crmCallSetup.in_app_available ? <VoipPage /> : null;
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
