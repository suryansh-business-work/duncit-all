import { create } from 'zustand';
import { logs } from '@duncit/logs';

import {
  clearDeviceSession,
  loadDeviceSession,
  saveDeviceSession,
  type DeviceSession,
} from './deviceSession';

type HydrationStatus = 'idle' | 'loading' | 'ready';

/** What a heartbeat brings back: the job, name and session the server now holds for this device. */
export type DeviceRefresh = Partial<
  Pick<DeviceSession, 'token' | 'expiresAt' | 'deviceName' | 'role'>
>;

interface DeviceSessionState {
  /** The paired device's session, or null when this phone is not a venue device. */
  session: DeviceSession | null;
  status: HydrationStatus;
  /** The server ended the session (revoked, expired, removed): the start screen says so once. */
  ended: boolean;
  /** When the server last answered a heartbeat (its clock). */
  lastBeatAt: string | null;
  /** Whether the last heartbeat got an answer; null before the first. */
  reachable: boolean | null;
  /** Read the saved session once; later calls do nothing. */
  hydrate: () => Promise<void>;
  /** Keep a session the pairing has just handed out. */
  start: (session: DeviceSession) => Promise<void>;
  /** A heartbeat's answer for the session `token`; ignored once that session is gone. */
  refresh: (token: string, patch: DeviceRefresh, serverTime: string) => Promise<void>;
  /** The last heartbeat got no answer: keep the session and try again later. */
  unreachable: () => void;
  /** Forget the session on this phone; `ended` when the server ended it. */
  forget: (ended: boolean) => Promise<void>;
  dismissEnded: () => void;
}

/** Why a secure-store call failed, for the log (its message only). */
const reason = (error: unknown) => (error instanceof Error ? error.message : '');

/** Saving never blocks the device: a failed write is logged (never the session itself). */
const persist = (write: Promise<void>, step: string) =>
  write.catch((error: unknown) => {
    logs.mobileApp.warn('venue-device', step, { message: reason(error) });
  });

const changed = (session: DeviceSession, patch: DeviceRefresh) =>
  (Object.keys(patch) as (keyof DeviceRefresh)[]).some((key) => patch[key] !== session[key]);

/**
 * The phone or tablet paired to a venue (Venue Studio only). Persisted in the
 * secure store; the navigator shows the device's tabs while a session is
 * here, and the GraphQL client hands it to every Venue Smart call.
 */
export const useDeviceSessionStore = create<DeviceSessionState>((set, get) => ({
  session: null,
  status: 'idle',
  ended: false,
  lastBeatAt: null,
  reachable: null,
  hydrate: async () => {
    if (get().status !== 'idle') return;
    set({ status: 'loading' });
    try {
      const saved = await loadDeviceSession();
      // A pairing finished while the store was being read is newer: keep it.
      set((state) => ({ session: state.session ?? saved, status: 'ready' }));
    } catch (error: unknown) {
      logs.mobileApp.warn('venue-device', 'hydrate', { message: reason(error) });
      set({ status: 'ready' });
    }
  },
  start: async (session) => {
    set({ session, status: 'ready', ended: false, lastBeatAt: null, reachable: null });
    await persist(saveDeviceSession(session), 'save');
  },
  refresh: async (token, patch, serverTime) => {
    const { session } = get();
    if (session?.token !== token) return;
    set({ lastBeatAt: serverTime, reachable: true });
    if (!changed(session, patch)) return;
    const next = { ...session, ...patch };
    set({ session: next });
    await persist(saveDeviceSession(next), 'save');
  },
  unreachable: () => set({ reachable: false }),
  forget: async (ended) => {
    set({ session: null, ended, lastBeatAt: null, reachable: null });
    await persist(clearDeviceSession(), 'clear');
  },
  dismissEnded: () => set({ ended: false }),
}));

/** The paired device's session for a GraphQL call, or null in owner mode. */
export const currentDeviceSession = (): string | null =>
  useDeviceSessionStore.getState().session?.token ?? null;

/** The paired device's session while this phone is a venue device, else null (for screens that differ in device mode). */
export const useVenueDevice = (): DeviceSession | null => useDeviceSessionStore((s) => s.session);
