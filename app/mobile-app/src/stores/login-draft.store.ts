import { create } from 'zustand';

import type { ContactLookup } from '@/services/auth.service';

interface LoginDraftState {
  /** What was typed into the one box on the sign-in screen; memory only. */
  contact: ContactLookup | null;
  setContact: (contact: ContactLookup | null) => void;
}

/**
 * The number or address a sign-in step is about. Each step is its own stack
 * entry, and it travels here rather than as a route parameter so a phone number
 * or an address never lands in a URL or the browser history.
 */
export const useLoginDraftStore = create<LoginDraftState>((set) => ({
  contact: null,
  setContact: (contact) => set({ contact }),
}));
