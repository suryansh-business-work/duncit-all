import { create } from 'zustand';
import type { AiLimitNotice } from '@duncit/utils';

interface AiLimitState {
  /** The refusal the dialog is open on; null while it is closed. */
  notice: AiLimitNotice | null;
  /** A limit stopped an AI call. Nothing for null; the first one stays while the dialog is open. */
  raise: (notice: AiLimitNotice | null) => void;
  close: () => void;
}

/**
 * "An AI usage limit stopped something" — set by the GraphQL client, an Ask
 * Duncit answer or its voice, and read by the one dialog at the app root. The
 * native twin of mWeb's window event (@duncit/utils ai-limit-events).
 */
export const useAiLimitStore = create<AiLimitState>((set) => ({
  notice: null,
  raise: (notice) => {
    if (notice) set((state) => ({ notice: state.notice ?? notice }));
  },
  close: () => set({ notice: null }),
}));

/** Raise it from outside React. */
export const raiseAiLimit = (notice: AiLimitNotice | null): void =>
  useAiLimitStore.getState().raise(notice);
