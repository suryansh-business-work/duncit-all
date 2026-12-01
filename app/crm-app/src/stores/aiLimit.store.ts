import { create } from 'zustand';
import type { AiLimitNotice } from '@duncit/utils';

interface AiLimitState {
  /** The refusal the dialog is open on; null while it is closed. */
  notice: AiLimitNotice | null;
  /** A limit stopped an AI call. Nothing for null; the first one stays while the dialog is open. */
  raise: (notice: AiLimitNotice | null) => void;
  close: () => void;
}

/** "An AI usage limit stopped something": set by the GraphQL client, read by the dialog at the app root. */
export const useAiLimitStore = create<AiLimitState>((set) => ({
  notice: null,
  raise: (notice) => {
    if (notice) set((state) => ({ notice: state.notice ?? notice }));
  },
  close: () => set({ notice: null }),
}));
