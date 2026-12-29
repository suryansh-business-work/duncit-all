import { create } from 'zustand';
import { logs } from '@duncit/logs';

import { getItem, setItem } from '@/services/secure-storage';

const KEY = 'duncit.intro.seen';

interface IntroState {
  /** Whether this device has been past the slider; null until read on launch. */
  seen: boolean | null;
  hydrate: () => Promise<void>;
  markSeen: () => void;
}

const logFailure = (fn: string) => (error: unknown) => {
  logs.mobileApp.warn('intro.store', fn, { error });
};

/** The first-visit slider is shown once per install. */
export const useIntroStore = create<IntroState>((set, get) => ({
  seen: null,
  hydrate: async () => {
    try {
      const stored = await getItem(KEY);
      // A visit marked while the read was in flight stays marked.
      set({ seen: get().seen === true || stored === '1' });
    } catch (error) {
      // Unreadable storage skips the slider: sign-in must never sit behind a
      // screen that would come back on every launch.
      logFailure('hydrate')(error);
      set({ seen: true });
    }
  },
  markSeen: () => {
    if (get().seen === true) return;
    set({ seen: true });
    setItem(KEY, '1').catch(logFailure('markSeen'));
  },
}));
