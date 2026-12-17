import { VenueCameraKind } from '@/generated/graphql/graphql';

import type { NetworkCamera, ReachableCamera } from '../network/networkCamera';
import type { useNetworkCounting } from '../network/useNetworkCounting';
import { DOOR, TABLES } from './camera';

/** The front door's CCTV camera on the venue's Wi-Fi: the phone fixture's door line, 10 fps. */
export const NETWORK_DOOR: ReachableCamera = {
  ...DOOR,
  id: 'n1',
  name: 'Door CCTV',
  kind: VenueCameraKind.Rtsp,
  network: { host: '192.168.1.20', port: 554, path: '/stream1' },
};

/** A recorder channel over the window tables. */
export const NETWORK_TABLES: ReachableCamera = {
  ...TABLES,
  id: 'n2',
  name: 'Window CCTV',
  kind: VenueCameraKind.NvrChannel,
  network: { host: '192.168.1.30', port: 554, path: '/ch2' },
};

/** A door camera with no line drawn yet. */
export const NETWORK_UNSET: ReachableCamera = {
  ...NETWORK_DOOR,
  id: 'n3',
  name: 'Back door',
  area: '',
  counting_line: null,
};

/** An IP camera the server lists without an address (an older record). */
export const NETWORK_NO_ADDRESS: NetworkCamera = { ...NETWORK_DOOR, id: 'n4', network: null };

/** What useNetworkCounting gives a running door camera: 7 in, 2 waiting to send, 10 fps. */
export const networkCounting = (
  overrides: Partial<ReturnType<typeof useNetworkCounting>> = {},
): ReturnType<typeof useNetworkCounting> => ({
  status: 'counting',
  problem: null,
  view: {
    totals: { in: 7, out: 2, insideNow: 5 },
    tracks: [],
    occupied: ['t1'],
    avgMs: 60,
    running: true,
  },
  sync: { pending: 2, dropped: 0, problem: null, add: jest.fn(), flush: jest.fn() },
  power: { batteryLevel: 0.4, charging: false, lowPowerMode: false },
  fps: 10,
  retry: jest.fn(),
  ...overrides,
});
