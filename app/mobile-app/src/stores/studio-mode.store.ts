import { create } from 'zustand';
import type { PartnerStudioMode } from '@duncit/utils';

import { getLastStudio, getStudioMode, setStudioMode } from '@/services/studio-mode';
import type { StudioMode } from '@/utils/studio-mode';

interface StudioModeState {
  mode: StudioMode;
  /** The partner studio opened last, kept while back in User mode. */
  lastStudio: PartnerStudioMode | null;
  hydrated: boolean;
  /** Restore the persisted studio mode on launch. */
  hydrate: () => Promise<void>;
  /** Switch + persist the active studio mode. */
  setMode: (mode: StudioMode) => void;
}

/** Active studio mode (User / Host / Venue / ecomm) — persisted via secure-store,
 * mirroring `theme.store`. Drives the sidebar menu + header studio badge. */
export const useStudioModeStore = create<StudioModeState>((set) => ({
  mode: 'USER',
  lastStudio: null,
  hydrated: false,
  hydrate: async () => {
    const [saved, lastStudio] = await Promise.all([getStudioMode(), getLastStudio()]);
    set({ mode: saved ?? 'USER', lastStudio, hydrated: true });
  },
  setMode: (mode) => {
    set(mode === 'USER' ? { mode } : { mode, lastStudio: mode });
    setStudioMode(mode).catch(() => undefined);
  },
}));
