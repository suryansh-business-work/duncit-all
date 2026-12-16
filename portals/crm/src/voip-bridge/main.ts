import type { CrmVoipBridgeEvent } from '@duncit/utils';
import { logs } from '@duncit/logs';
import { createVobizClient } from '../lib/vobizClient';
import { createVoipBridge } from './bridge';

declare global {
  interface Window {
    /** The Duncit CRM app's WebView. */
    ReactNativeWebView?: { postMessage: (message: string) => void };
    /** The app runs a command here (WebView injectJavaScript). */
    duncitVoip?: (command: unknown) => Promise<void>;
  }
}

/**
 * Starts the calling page inside the Duncit CRM app's WebView and tells the
 * app it is ready, and again whenever the network comes back (the app then
 * signs in again if calling had dropped).
 */
export function startVoipBridgePage(win: Window = window): void {
  const post = (event: CrmVoipBridgeEvent) => win.ReactNativeWebView?.postMessage(JSON.stringify(event));
  const run = createVoipBridge({ post, createClient: createVobizClient });
  win.duncitVoip = (command) =>
    run(command).catch((error: unknown) => logs.portal.crm.error('voipBridge', 'command', { error }));
  win.addEventListener('online', () => post({ type: 'online' }));
  post({ type: 'loaded' });
}

startVoipBridgePage();
