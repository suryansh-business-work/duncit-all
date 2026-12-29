import { create } from 'zustand';

interface SignupWelcomeState {
  /** True from the moment an account is made until the first screen has shown. */
  justJoined: boolean;
  /** An address still to be verified, when the account was made with one. */
  verifyEmail: string | null;
  joined: (verifyEmail: string | null) => void;
  clear: () => void;
}

/** What the screen right after signup says to a new account. Memory only. */
export const useSignupWelcomeStore = create<SignupWelcomeState>((set) => ({
  justJoined: false,
  verifyEmail: null,
  joined: (verifyEmail) => set({ justJoined: true, verifyEmail }),
  clear: () => set({ justJoined: false, verifyEmail: null }),
}));
