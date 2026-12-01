import { create } from 'zustand';
import { fireAndForget, logs } from '@duncit/logs';

import { readValue, removeValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';

export type ColorMode = 'light' | 'dark';

interface AppearanceState {
  /** The person's choice; null = follow the phone, as until they pick. */
  mode: ColorMode | null;
  hydrate: () => Promise<void>;
  /** Flip from the mode on screen now, and remember it — the portal's light/dark switch. */
  toggle: (current: ColorMode) => void;
  /** Settings › Appearance: light, dark, or back to following the phone (null). */
  choose: (mode: ColorMode | null) => void;
}

const isMode = (value: string | null): value is ColorMode => value === 'light' || value === 'dark';

export const useAppearanceStore = create<AppearanceState>((set, get) => ({
  mode: null,
  hydrate: async () => {
    const saved = await readValue(STORAGE_KEYS.colorMode);
    if (isMode(saved)) set({ mode: saved });
  },
  toggle: (current) => get().choose(current === 'dark' ? 'light' : 'dark'),
  choose: (mode) => {
    set({ mode });
    const saving = mode
      ? writeValue(STORAGE_KEYS.colorMode, mode)
      : removeValue(STORAGE_KEYS.colorMode);
    fireAndForget(saving, logs.crmApp, 'crm-app/appearance', 'save');
  },
}));

/** The mode the app shows: the saved choice, else the phone's. */
export const resolveColorMode = (
  saved: ColorMode | null,
  system: string | null | undefined,
): ColorMode => saved ?? (system === 'dark' ? 'dark' : 'light');
