import { create } from 'zustand';

import { config, demoServer } from '@/constants/config';
import { readValue, removeValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';

/**
 * Which server the app talks to: Duncit's own, or the demo workspace's — a
 * separate server that holds sample data only, for a person trying the app (an
 * app store reviewer). The two share nothing: a session belongs to the server
 * that gave it, so the workspace only ever changes while signed out.
 */
interface WorkspaceState {
  /** The demo server in use; null for Duncit's own. */
  demo: string | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  /** False when the address is not one the app may use. */
  enter: (url: string) => Promise<boolean>;
  leave: () => Promise<void>;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  demo: null,
  hydrated: false,
  hydrate: async () => {
    // Checked again on every launch: what is stored is never trusted as it is.
    set({ demo: demoServer(await readValue(STORAGE_KEYS.demoServer)), hydrated: true });
  },
  enter: async (url) => {
    const demo = demoServer(url);
    if (!demo) return false;
    await writeValue(STORAGE_KEYS.demoServer, demo);
    set({ demo, hydrated: true });
    return true;
  },
  leave: async () => {
    await removeValue(STORAGE_KEYS.demoServer);
    set({ demo: null, hydrated: true });
  },
}));

/** The server for the next request, read from the device the first time anyone asks. */
export async function activeApiUrl(): Promise<string> {
  if (!useWorkspaceStore.getState().hydrated) await useWorkspaceStore.getState().hydrate();
  return useWorkspaceStore.getState().demo ?? config.apiUrl;
}
