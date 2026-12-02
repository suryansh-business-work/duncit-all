import { create } from 'zustand';
import { logs } from '@duncit/logs';

import { readValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';

/**
 * Usage analytics in the CRM app (decided 2026-12-02): a one-time notice after
 * sign-in says what is collected and why; once the person has acknowledged
 * it, analytics are on, and Settings has the switch to turn them off. The
 * answer names who gave it, so another person signing in on the same phone
 * sees the notice for themselves. Kept in the secure store.
 */

export interface AnalyticsConsent {
  user_id: string;
  acknowledged_at: string;
  opted_out: boolean;
}

interface AnalyticsConsentState {
  consent: AnalyticsConsent | null;
  /** The signed-in person; null while signed out. */
  userId: string | null;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setUser: (userId: string | null) => void;
  /** The notice was read: analytics on. */
  acknowledge: () => Promise<void>;
  /** The Settings switch. */
  setOptedOut: (optedOut: boolean) => Promise<void>;
}

/** What was stored, or null when there is nothing usable. */
export function parseAnalyticsConsent(raw: string | null): AnalyticsConsent | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<AnalyticsConsent>;
    if (typeof value.user_id !== 'string' || typeof value.acknowledged_at !== 'string') return null;
    return {
      user_id: value.user_id,
      acknowledged_at: value.acknowledged_at,
      opted_out: value.opted_out === true,
    };
  } catch {
    return null;
  }
}

const mine = (state: Pick<AnalyticsConsentState, 'consent' | 'userId'>) =>
  state.userId !== null && state.consent?.user_id === state.userId ? state.consent : null;

/** The signed-in person has not seen the notice yet. */
export const needsDisclosure = (
  state: Pick<AnalyticsConsentState, 'consent' | 'userId' | 'hydrated'>,
): boolean => state.hydrated && state.userId !== null && mine(state) === null;

/** Analytics may run: the signed-in person acknowledged the notice and has not turned them off. */
export const analyticsOn = (
  state: Pick<AnalyticsConsentState, 'consent' | 'userId' | 'hydrated'>,
): boolean => state.hydrated && mine(state)?.opted_out === false;

export const useAnalyticsConsentStore = create<AnalyticsConsentState>((set, get) => {
  const save = async (consent: AnalyticsConsent) => {
    set({ consent });
    await writeValue(STORAGE_KEYS.analyticsConsent, JSON.stringify(consent));
  };
  return {
    consent: null,
    userId: null,
    hydrated: false,
    hydrate: async () => {
      const raw = await readValue(STORAGE_KEYS.analyticsConsent).catch((error: unknown) => {
        // An unreadable keystore is an unanswered notice, never a crash.
        logs.crmApp.warn('crm-app/analyticsConsent', 'hydrate', { error });
        return null;
      });
      set({ consent: parseAnalyticsConsent(raw), hydrated: true });
    },
    setUser: (userId) => set({ userId }),
    acknowledge: async () => {
      const { userId } = get();
      if (!userId) return;
      await save({ user_id: userId, acknowledged_at: new Date().toISOString(), opted_out: false });
    },
    setOptedOut: async (optedOut) => {
      const state = get();
      if (!state.userId) return;
      const current = mine(state);
      await save({
        user_id: state.userId,
        acknowledged_at: current?.acknowledged_at ?? new Date().toISOString(),
        opted_out: optedOut,
      });
    },
  };
});
