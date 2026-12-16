/**
 * The part of the Vobiz browser SDK (vobiz-webrtc-sdk, which ships no types)
 * that the CRM uses. The SDK is loaded only when in-app calling is available,
 * so agents without it never download it.
 */

export interface VobizAudioDevices {
  set: (deviceId: string) => void;
}

export interface VobizClient {
  loginWithAccessTokenGenerator: (generator: { getAccessToken: () => Promise<string | null> }) => boolean;
  logout: () => void;
  call: (destination: string, extraHeaders: Record<string, string>) => boolean;
  mute: () => void;
  unmute: () => void;
  hangup: () => void;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  webRTC: () => boolean;
  audio: { microphoneDevices: VobizAudioDevices; speakerDevices: VobizAudioDevices };
}

interface VobizModule {
  new (options: Record<string, unknown>): { client: VobizClient };
}

/** The SDK's own events this app listens to. */
export const VOBIZ_EVENTS = {
  login: 'onLogin',
  loginFailed: 'onLoginFailed',
  connection: 'onConnectionChange',
  calling: 'onCalling',
  answered: 'onCallAnswered',
  failed: 'onCallFailed',
  terminated: 'onCallTerminated',
  media: 'onMediaPermission',
  permissionDenied: 'onPermissionDenied',
  notSupported: 'onWebrtcNotSupported',
} as const;

/**
 * A new SDK client. Only errors are logged: at info level the SDK prints the
 * calling token. Noise reduction stays off, so the SDK never fetches its
 * audio worklet from a third-party host.
 */
export async function createVobizClient(): Promise<VobizClient> {
  const mod = (await import('vobiz-webrtc-sdk')) as unknown as { default: VobizModule };
  return new mod.default({ debug: 'ERROR', enableNoiseReduction: false, closeProtection: false }).client;
}
