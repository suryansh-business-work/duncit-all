import NetInfo from '@react-native-community/netinfo';
import { logs } from '@duncit/logs';
import {
  VENUE_LIVE_EVENT,
  VENUE_LIVE_LIMITS,
  type VenueLanTarget,
  type VenueLiveDemand,
  type VenueLiveWatchAnswer,
} from '@duncit/utils';

import { toErrorMessage } from '@/utils/errors';
import { fireAndForget } from '@/utils/fire-and-forget';

import { openLiveSocket } from '../../../../mobile-app/src/venueSmart/live/liveConnection';
import { lanSealOf, newLanKey } from './lanSeal';
import { startLanServer, type LanServer } from './lanServer';

/** What watching asks of one camera right now. */
export interface LiveDemand {
  /** People watching it. */
  watching: number;
  /** Pictures a second they need; 0 while nobody watches, so nothing is made. */
  fps: number;
}

/**
 * How this phone can be watched right now: straight over the Wi-Fi it is on
 * (`lan`), only through Duncit (`server`), not at all because the venue
 * switched live view off (`off`), or not yet, as Duncit cannot be reached.
 */
export type LiveLink = 'lan' | 'server' | 'off' | 'none';

export interface LivePublisher {
  /** A camera runs on this phone from now on; answers how to take it off. */
  add: (cameraId: string, onDemand: (demand: LiveDemand) => void) => () => void;
  picture: (cameraId: string, jpeg: Uint8Array) => void;
  stop: () => void;
}

interface Running {
  watching: number;
  relay: boolean;
  relayedAt: number;
  onDemand: (demand: LiveDemand) => void;
}

/** A picture a little early still counts: the camera's own clock is not exact. */
const SLACK_MS = 40;
const RELAY_EVERY_MS = 1000 / VENUE_LIVE_LIMITS.relayFps - SLACK_MS;

const ipOf = (details: unknown): string | null => {
  const ip =
    typeof details === 'object' && details !== null && 'ipAddress' in details
      ? details.ipAddress
      : null;
  return typeof ip === 'string' && ip ? ip : null;
};

/**
 * The camera phone's side of the live view. It tells Duncit which cameras run
 * here and where this phone is on the venue's Wi-Fi, and hands out pictures
 * only while somebody watches: straight over the Wi-Fi to those on it, and
 * through Duncit to those who are not. Nothing is kept.
 */
export function createLivePublisher(
  deviceSession: string,
  onLink: (link: LiveLink) => void,
): LivePublisher {
  const socket = openLiveSocket({ deviceSession });
  const cameras = new Map<string, Running>();
  const key = newLanKey();
  let server: LanServer | null = null;
  let host: string | null = null;
  let stopped = false;

  const target = (): VenueLanTarget | null =>
    server && host ? { host, port: server.port, key } : null;

  const publish = (cameraId: string) => {
    if (!socket.connected) return;
    const said = { camera_id: cameraId, lan: target() };
    socket.emit(VENUE_LIVE_EVENT.PUBLISH, said, (answer: VenueLiveWatchAnswer) => {
      if (answer.ok) {
        onLink(said.lan ? 'lan' : 'server');
        return;
      }
      onLink(answer.reason === 'off' ? 'off' : 'none');
      logs.mobileApp.warn('venue-smart', 'livePublish', { cameraId, reason: answer.reason });
    });
  };
  const publishAll = () => {
    for (const cameraId of cameras.keys()) publish(cameraId);
  };

  const tell = (cameraId: string, camera: Running) => {
    const near = server ? server.viewers(cameraId) : 0;
    const through = camera.relay ? VENUE_LIVE_LIMITS.relayFps : 0;
    camera.onDemand({
      watching: Math.max(camera.watching, near),
      fps: near > 0 ? VENUE_LIVE_LIMITS.lanFps : through,
    });
  };
  const tellAll = () => {
    for (const [cameraId, camera] of cameras) tell(cameraId, camera);
  };
  const demand = (cameraId: string, watching: number, relay: boolean) => {
    const camera = cameras.get(cameraId);
    if (!camera) return;
    camera.watching = watching;
    camera.relay = relay;
    tell(cameraId, camera);
  };

  socket.on('connect', publishAll);
  socket.on('disconnect', () => {
    onLink('none');
    for (const cameraId of cameras.keys()) demand(cameraId, 0, false);
  });
  socket.on(VENUE_LIVE_EVENT.DEMAND, (asked: VenueLiveDemand) =>
    demand(asked.camera_id, asked.watching, asked.relay),
  );
  socket.on(VENUE_LIVE_EVENT.STOPPED, ({ camera_id }: { camera_id: string }) =>
    demand(camera_id, 0, false),
  );

  const openLan = async () => {
    const started = await startLanServer(await lanSealOf(key), tellAll);
    if (stopped) {
      started?.close();
      return;
    }
    server = started;
    logs.mobileApp.info('venue-smart', 'liveLan', { port: started?.port ?? null });
    publishAll();
  };
  fireAndForget(
    openLan().catch((error: unknown) =>
      // The pictures still go through Duncit.
      logs.mobileApp.warn('venue-smart', 'liveLan', {
        message: toErrorMessage(error),
      }),
    ),
  );
  const unfollow = NetInfo.addEventListener(({ type, details }) => {
    const next = type === 'wifi' || type === 'ethernet' ? ipOf(details) : null;
    if (next === host) return;
    host = next;
    publishAll();
  });

  return {
    add: (cameraId, onDemand) => {
      const camera = { watching: 0, relay: false, relayedAt: 0, onDemand };
      cameras.set(cameraId, camera);
      publish(cameraId);
      return () => {
        if (cameras.get(cameraId) !== camera) return;
        cameras.delete(cameraId);
        socket.emit(VENUE_LIVE_EVENT.UNPUBLISH, { camera_id: cameraId });
      };
    },
    picture: (cameraId, jpeg) => {
      const camera = cameras.get(cameraId);
      if (!camera || jpeg.byteLength > VENUE_LIVE_LIMITS.maxFrameBytes) return;
      server?.send(cameraId, jpeg);
      const now = Date.now();
      if (!camera.relay || now - camera.relayedAt < RELAY_EVERY_MS) return;
      camera.relayedAt = now;
      socket.volatile.emit(VENUE_LIVE_EVENT.FRAME, cameraId, jpeg);
    },
    stop: () => {
      stopped = true;
      cameras.clear();
      unfollow();
      server?.close();
      socket.disconnect();
    },
  };
}
