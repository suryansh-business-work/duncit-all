import { vi } from 'vitest';

type Handler = (...args: unknown[]) => void;
type Generator = { getAccessToken: () => Promise<string | null> };

/** A stand-in for the Vobiz browser SDK's client: records what the CRM asks of it and lets a test fire its events. */
export function createFakeVobiz() {
  const handlers = new Map<string, Handler>();
  const state = { generator: null as Generator | null };
  const client = {
    loginWithAccessTokenGenerator: vi.fn((generator: Generator) => {
      state.generator = generator;
      return true;
    }),
    logout: vi.fn(),
    call: vi.fn((_destination: string, _headers: Record<string, string>) => true),
    mute: vi.fn(),
    unmute: vi.fn(),
    hangup: vi.fn(),
    on: vi.fn((event: string, handler: Handler) => {
      handlers.set(event, handler);
    }),
    webRTC: vi.fn(() => true),
    audio: { microphoneDevices: { set: vi.fn() }, speakerDevices: { set: vi.fn() } },
  };
  return {
    client,
    /** Fire one of the SDK's events, as the SDK would. */
    emit: (event: string, ...args: unknown[]) => handlers.get(event)?.(...args),
    /** The token generator the CRM handed to the SDK. */
    token: () => state.generator?.getAccessToken() ?? Promise.resolve(null),
  };
}

export type FakeVobiz = ReturnType<typeof createFakeVobiz>;
