import {
  canWatchVenueCameraAgain,
  isVenueLiveWaiting,
  joinedVenueCamera,
  nextVenueCameraName,
  VENUE_CAMERA_NAME_KEY,
  VENUE_LIVE_EVENT,
  venueCameraPairingInput,
  watchVenueCamera,
  type VenueLiveMode,
  type VenueLiveView,
} from '@duncit/utils';
import { defineDemo, type PackageDemo } from '../../types';

interface WatchMock {
  /** The venue's switch, as the Venues portal sets it. */
  mode: VenueLiveMode;
  /** The camera's phone is running it. */
  online: boolean;
  /** The person watching is on the venue's own Wi-Fi, in an app (a browser never reaches it). */
  sameWifi: boolean;
}

interface PairMock {
  purpose: 'ENTRY' | 'TABLES';
  before: { id: string; name: string }[];
  now: { id: string; name: string }[];
}

/** The first state the server sends for this mock, with the camera phone answering on the Wi-Fi or not. */
function watched({ mode, online, sameWifi }: WatchMock) {
  const seen: VenueLiveView[] = [];
  let last: VenueLiveView = { status: 'connecting', path: null };
  const asked: string[] = [];
  const watch = watchVenueCamera<string>({
    cameraId: 'cam-1',
    connectLan: (_id, _target, handlers) => {
      if (sameWifi) handlers.onFrame('picture');
      else handlers.onClose();
      return () => undefined;
    },
    read: () => 'picture',
    onView: (view) => {
      seen.push(view);
      last = view;
    },
    onFrame: () => undefined,
    socket: {
      connected: true,
      on: () => undefined,
      off: () => undefined,
      emit: (event, _sent, answer) => {
        asked.push(event);
        if (event !== VENUE_LIVE_EVENT.WATCH) return;
        const reply = answer as (sent: unknown) => void;
        if (mode === 'OFF') reply({ ok: false, reason: 'off' });
        else
          reply({
            ok: true,
            state: { camera_id: 'cam-1', online, relay_allowed: mode === 'AUTO', lan: { host: '192.0.2.7', port: 5050, key: 'ab' } },
          });
      },
    },
  });
  watch.stop();
  return { seen, last, asked };
}

export const venueLiveDemos: PackageDemo[] = [
  defineDemo<WatchMock>({
    id: 'venue-live-watch',
    title: 'venue-live — which way a camera’s live picture comes',
    note: 'Set sameWifi to false and the pictures are asked for through Duncit; with mode LOCAL_ONLY as well, the person is told to join the Wi-Fi.',
    mock: { mode: 'AUTO', online: true, sameWifi: true },
    compute: (mock) => {
      const { seen, last, asked } = watched(mock);
      return {
        states: seen.map((view) => (view.path ? `${view.status} (${view.path})` : view.status)),
        askedOfDuncit: asked,
        spinner: isVenueLiveWaiting(last.status),
        watchAgain: canWatchVenueCameraAgain(last.status),
      };
    },
  }),
  defineDemo<PairMock>({
    id: 'venue-camera-pairing',
    title: 'venue-camera-pairing — another phone becomes a camera with one QR',
    note: 'The name is the first free one. Remove the last camera from "now" and nobody has joined yet.',
    mock: {
      purpose: 'ENTRY',
      before: [{ id: 'cam-1', name: 'Door camera' }],
      now: [
        { id: 'cam-1', name: 'Door camera' },
        { id: 'cam-2', name: 'Door camera 2' },
      ],
    },
    compute: ({ purpose, before, now }) => {
      const base = { ENTRY: 'Door camera', TABLES: 'Tables camera' }[purpose];
      return {
        nameKey: VENUE_CAMERA_NAME_KEY[purpose],
        sent: venueCameraPairingInput('venue-1', 'CAMERA', { name: nextVenueCameraName(base, before), purpose }),
        joined: joinedVenueCamera(before, now) ?? null,
      };
    },
  }),
];
