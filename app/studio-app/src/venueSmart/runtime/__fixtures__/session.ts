import type { useCountingSession } from '../session/useCountingSession';

export type Session = ReturnType<typeof useCountingSession>;

/** A counting session at a door: 3 came in, 1 went out, one person tracked now, all sent, charging. */
export function sessionOf(over: Partial<Session> = {}): Session {
  return {
    status: 'counting',
    view: {
      totals: { in: 3, out: 1, insideNow: 2 },
      tracks: [{ id: 7, box: { x1: 0.4, y1: 0.3, x2: 0.6, y2: 0.8 }, score: 0.9, hits: 5, age: 5 }],
      occupied: [],
      avgMs: 41,
      running: true,
    },
    sync: { pending: 0, dropped: 0, problem: null, add: jest.fn(), flush: jest.fn() },
    power: { batteryLevel: 0.8, charging: true, lowPowerMode: false },
    permission: 'granted',
    requestPermission: jest.fn(async () => true),
    link: 'lan',
    watching: false,
    cameraProps: { isActive: true, device: 'back', outputs: [] },
    attempt: 0,
    retry: jest.fn(),
    switchCamera: jest.fn(),
    ...over,
  };
}
