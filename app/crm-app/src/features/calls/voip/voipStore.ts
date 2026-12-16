import { create } from 'zustand';
import type { CrmVoipBridgeCommand, CrmVoipError, CrmVoipState } from '@duncit/utils';

interface VoipData {
  /** The server offers talking from the app (Vobiz with in-app calling set up). */
  available: boolean;
  state: CrmVoipState;
  error: CrmVoipError | null;
  /** The call's sound comes out of the loudspeaker instead of the earpiece. */
  speaker: boolean;
  /** The calling page's way in; null while it is not loaded. */
  send: ((command: CrmVoipBridgeCommand) => void) | null;
  /** Bumped to sign in to calling again (Try again, back online). */
  attempt: number;
}

export interface VoipStore extends VoipData {
  /** Place the logged call; false (with an error) when the app is not signed in to calling. */
  call: (logId: string, to: string) => boolean;
  mute: (on: boolean) => void;
  hangup: () => void;
  retry: () => void;
  /** Signed out, or calling is no longer offered: back to nothing. */
  reset: () => void;
}

const INITIAL: VoipData = {
  available: false,
  state: 'off',
  error: null,
  speaker: false,
  send: null,
  attempt: 0,
};

/**
 * The app as the agent's phone (the CRM portal's `useVobizPhone`): the Vobiz
 * browser SDK runs in a hidden WebView (`VoipBridge`), and this store is what
 * the call screens read and press. Only the lead's phone rings.
 */
export const useVoipStore = create<VoipStore>((set, get) => ({
  ...INITIAL,
  call: (logId, to) => {
    const { send, state } = get();
    if (!send || state !== 'ready') {
      set({ error: 'NOT_REGISTERED' });
      return false;
    }
    set({ error: null });
    send({ type: 'call', logId, to });
    return true;
  },
  mute: (on) => get().send?.({ type: 'mute', on }),
  hangup: () => get().send?.({ type: 'hangup' }),
  retry: () => set((s) => ({ attempt: s.attempt + 1, error: null })),
  reset: () => set(INITIAL),
}));
