/**
 * The hub that joins a camera's phone with whoever watches it: what each side
 * is told, which pictures are passed on, and the limits. No database and no
 * socket: a connection here only writes down what it was sent.
 */
import { VENUE_LIVE_LIMITS, VENUE_LIVE_MAX_PER_SOCKET } from '../../venueLive.constants';
import { VenueLiveHub, type LivePeer } from '../../venueLive.hub';

const VENUE = 'venue-1';
const DOOR = 'door';
const LAN = { host: '192.168.1.9', port: 8123, key: 'ab'.repeat(32) };

type Sent = [event: string, payload: unknown];

const peer = (id: string) => {
  const sent: Sent[] = [];
  const pictures: [string, string][] = [];
  const self: LivePeer & { sent: Sent[]; pictures: [string, string][]; take: () => Sent[] } = {
    id,
    open: true,
    sent,
    pictures,
    send: (event, payload) => sent.push([event, payload]),
    sendPicture: (cameraId, jpeg) => pictures.push([cameraId, jpeg.toString()]),
    take: () => sent.splice(0),
  };
  return self;
};

const demand = (watching: number, relay: boolean, camera = DOOR): Sent => ['demand', { camera_id: camera, watching, relay }];
const state = (online: boolean, relayAllowed = true, lan: typeof LAN | null = null): Sent => [
  'state',
  { camera_id: DOOR, online, relay_allowed: relayAllowed, lan },
];
const jpeg = (text: string) => Buffer.from(text);

let clock = 0;
let hub: VenueLiveHub;

beforeEach(() => {
  clock = 1_000_000;
  hub = new VenueLiveHub(() => clock);
});

describe('watching a camera', () => {
  it('answers a camera nobody runs as off, and tells its viewers when a phone starts and stops it', () => {
    const viewer = peer('v');
    const phone = peer('p');
    expect(hub.watch(viewer, DOOR, VENUE, 'AUTO')).toEqual({ camera_id: DOOR, online: false, relay_allowed: true, lan: null });
    expect(hub.publish(phone, DOOR, LAN)).toBe(true);
    expect(viewer.take()).toEqual([state(true, true, LAN)]);
    expect(phone.take()).toEqual([demand(1, false)]);
    hub.unpublish(phone, DOOR);
    expect(viewer.take()).toEqual([state(false)]);
    expect(phone.take()).toEqual([]);
  });

  it('tells the phone how many watch, so it films for nobody once the last one leaves', () => {
    const phone = peer('p');
    const one = peer('v1');
    const two = peer('v2');
    hub.publish(phone, DOOR, null);
    hub.watch(one, DOOR, VENUE, 'AUTO');
    hub.watch(two, DOOR, VENUE, 'AUTO');
    hub.unwatch(one, DOOR);
    hub.unwatch(two, DOOR);
    hub.unwatch(two, DOOR);
    expect(phone.take()).toEqual([demand(0, false), demand(1, false), demand(2, false), demand(1, false), demand(0, false)]);
    expect([one.sent, two.sent]).toEqual([[], []]);
  });

  it('gives the reason only when watching ended for the viewer', () => {
    const viewer = peer('v');
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    hub.unwatch(viewer, DOOR, 'timeUp');
    expect(viewer.take()).toEqual([['stopped', { camera_id: DOOR, reason: 'timeUp' }]]);
    hub.unwatch(viewer, DOOR, 'timeUp');
    expect(viewer.take()).toEqual([]);
  });

  it('takes four viewers of one camera, and the same one again without counting it twice', () => {
    const viewers = Array.from({ length: VENUE_LIVE_LIMITS.maxViewers }, (_, at) => peer(`v${at}`));
    for (const viewer of viewers) expect(hub.watch(viewer, DOOR, VENUE, 'AUTO')).not.toBeNull();
    const late = peer('late');
    expect(hub.watch(late, DOOR, VENUE, 'AUTO')).toBeNull();
    expect(hub.camerasOf(late).watching).toEqual([]);
    expect(hub.watch(viewers[0], DOOR, VENUE, 'AUTO')).not.toBeNull();
    hub.unwatch(viewers[1], DOOR);
    expect(hub.watch(late, DOOR, VENUE, 'AUTO')).not.toBeNull();
  });

  it('counts how long a viewer has watched, from its last ask', () => {
    const viewer = peer('v');
    expect(hub.watchedFor(viewer, DOOR)).toBeNull();
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    clock += VENUE_LIVE_LIMITS.watchMs;
    expect(hub.watchedFor(viewer, DOOR)).toBe(VENUE_LIVE_LIMITS.watchMs);
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    expect(hub.watchedFor(viewer, DOOR)).toBe(0);
  });

  it('lets one connection watch eight cameras', () => {
    const viewer = peer('v');
    for (let at = 0; at < VENUE_LIVE_MAX_PER_SOCKET; at += 1) {
      expect(hub.canWatch(viewer, `camera-${at}`)).toBe(true);
      hub.watch(viewer, `camera-${at}`, VENUE, 'AUTO');
    }
    expect(hub.canWatch(viewer, 'camera-more')).toBe(false);
    // Asking again for one it already watches takes no new place.
    expect(hub.canWatch(viewer, 'camera-0')).toBe(true);
  });
});

describe('running a camera', () => {
  it('moves the camera to the connection that published last, and forgets the old one’s claim to it', () => {
    const before = peer('p1');
    const after = peer('p2');
    const viewer = peer('v');
    hub.publish(before, DOOR, null);
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    hub.publish(after, DOOR, LAN);
    expect(viewer.take()).toEqual([state(true, true, LAN)]);
    expect([hub.camerasOf(before).running, hub.camerasOf(after).running]).toEqual([[], [DOOR]]);
    // The old connection closing (or stopping late) does not take the camera from the new one.
    hub.unpublish(before, DOOR);
    hub.leave(before);
    expect(viewer.take()).toEqual([]);
    expect(hub.watch(viewer, DOOR, VENUE, 'AUTO')).toMatchObject({ online: true });
  });

  it('follows a phone whose place on the Wi-Fi changed', () => {
    const phone = peer('p');
    const viewer = peer('v');
    hub.publish(phone, DOOR, LAN);
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    const moved = { ...LAN, host: '192.168.1.77' };
    expect(hub.publish(phone, DOOR, moved)).toBe(true);
    expect(viewer.take()).toEqual([state(true, true, moved)]);
    expect(hub.camerasOf(phone).running).toEqual([DOOR]);
  });

  it('takes eight cameras on one connection, and still re-publishes one of them', () => {
    const box = peer('box');
    for (let at = 0; at < VENUE_LIVE_MAX_PER_SOCKET; at += 1) expect(hub.publish(box, `camera-${at}`, null)).toBe(true);
    expect(hub.publish(box, 'one-more', null)).toBe(false);
    expect(hub.publish(box, 'camera-3', LAN)).toBe(true);
    hub.unpublish(box, 'camera-0');
    expect(hub.publish(box, 'one-more', null)).toBe(true);
  });
});

describe('pictures through the server', () => {
  it('reach only the viewers that asked for them here, and only from the phone that runs the camera', () => {
    const phone = peer('p');
    const onWifi = peer('v1');
    const away = peer('v2');
    hub.publish(phone, DOOR, LAN);
    hub.watch(onWifi, DOOR, VENUE, 'AUTO');
    hub.watch(away, DOOR, VENUE, 'AUTO');
    phone.take();
    hub.relay(away, DOOR, true);
    expect(phone.take()).toEqual([demand(2, true)]);
    hub.picture(phone, DOOR, jpeg('one'));
    hub.picture(away, DOOR, jpeg('forged'));
    hub.picture(phone, 'someone-else’s', jpeg('lost'));
    expect([onWifi.pictures, away.pictures]).toEqual([[], [[DOOR, 'one']]]);
    hub.relay(away, DOOR, false);
    expect(phone.take()).toEqual([demand(2, false)]);
    clock += 1000;
    hub.picture(phone, DOOR, jpeg('two'));
    expect(away.pictures).toHaveLength(1);
  });

  it('drops an empty one, one over the size limit, and one that comes too soon', () => {
    const phone = peer('p');
    const viewer = peer('v');
    hub.publish(phone, DOOR, null);
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    hub.relay(viewer, DOOR, true);
    hub.picture(phone, DOOR, Buffer.alloc(0));
    hub.picture(phone, DOOR, Buffer.alloc(VENUE_LIVE_LIMITS.maxFrameBytes + 1, 'x'));
    expect(viewer.pictures).toEqual([]);
    hub.picture(phone, DOOR, Buffer.alloc(VENUE_LIVE_LIMITS.maxFrameBytes, 'x'));
    expect(viewer.pictures).toHaveLength(1);
    clock += 124;
    hub.picture(phone, DOOR, jpeg('too soon'));
    expect(viewer.pictures).toHaveLength(1);
    clock += 1;
    hub.picture(phone, DOOR, jpeg('in time'));
    expect(viewer.pictures[1]).toEqual([DOOR, 'in time']);
  });

  it('asks nothing of the phone for a connection that is not watching', () => {
    const phone = peer('p');
    hub.publish(phone, DOOR, null);
    phone.take();
    hub.relay(peer('stranger'), DOOR, true);
    expect(phone.take()).toEqual([]);
  });

  it('never go through the server in a Wi-Fi-only venue, whatever the viewer asks', () => {
    const phone = peer('p');
    const viewer = peer('v');
    hub.publish(phone, DOOR, LAN);
    expect(hub.watch(viewer, DOOR, VENUE, 'LOCAL_ONLY')).toMatchObject({ relay_allowed: false, lan: LAN });
    hub.relay(viewer, DOOR, true);
    hub.picture(phone, DOOR, jpeg('private'));
    expect(phone.take()).toEqual([demand(0, false), demand(1, false), demand(1, false)]);
    expect(viewer.pictures).toEqual([]);
  });
});

describe('the venue changes how pictures may travel', () => {
  const watched = () => {
    const phone = peer('p');
    const viewer = peer('v');
    const neighbour = peer('n');
    hub.publish(phone, DOOR, LAN);
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    hub.watch(neighbour, 'their-camera', 'venue-2', 'AUTO');
    hub.relay(viewer, DOOR, true);
    phone.take();
    return { phone, viewer, neighbour };
  };

  it('Wi-Fi only stops the pictures through the server at once, for that venue alone', () => {
    const { phone, viewer, neighbour } = watched();
    hub.setMode(VENUE, 'LOCAL_ONLY');
    expect(viewer.take()).toEqual([state(true, false, LAN)]);
    expect(phone.take()).toEqual([demand(1, false)]);
    hub.picture(phone, DOOR, jpeg('late'));
    expect(viewer.pictures).toEqual([]);
    expect(neighbour.take()).toEqual([]);
    hub.setMode(VENUE, 'LOCAL_ONLY');
    expect(viewer.take()).toEqual([]);
  });

  it('back to automatic allows them again, but the viewer has to ask', () => {
    const { phone, viewer } = watched();
    hub.setMode(VENUE, 'LOCAL_ONLY');
    viewer.take();
    phone.take();
    hub.setMode(VENUE, 'AUTO');
    expect(viewer.take()).toEqual([state(true, true, LAN)]);
    expect(phone.take()).toEqual([demand(1, false)]);
  });

  it('off ends every viewer of the venue’s cameras, and no other', () => {
    const { phone, viewer, neighbour } = watched();
    const second = peer('v2');
    hub.watch(second, DOOR, VENUE, 'AUTO');
    phone.take();
    hub.setMode(VENUE, 'OFF');
    const off: Sent = ['stopped', { camera_id: DOOR, reason: 'off' }];
    expect([viewer.take(), second.take(), neighbour.take()]).toEqual([[off], [off], []]);
    expect(phone.take()).toEqual([demand(1, false), demand(0, false)]);
    expect(hub.camerasOf(neighbour).watching).toEqual(['their-camera']);
  });
});

describe('a connection that closes', () => {
  it('on the viewer’s side stops the demand', () => {
    const phone = peer('p');
    const viewer = peer('v');
    hub.publish(phone, DOOR, null);
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    hub.relay(viewer, DOOR, true);
    phone.take();
    hub.leave(viewer);
    expect(phone.take()).toEqual([demand(0, false)]);
    expect(viewer.take()).toEqual([]);
  });

  it('on the phone’s side shows every camera it ran as off', () => {
    const phone = peer('p');
    const viewer = peer('v');
    hub.publish(phone, DOOR, LAN);
    hub.publish(phone, 'patio', null);
    hub.watch(viewer, DOOR, VENUE, 'AUTO');
    hub.leave(phone);
    expect(viewer.take()).toEqual([state(false)]);
    expect(hub.camerasOf(phone)).toEqual({ running: [], watching: [] });
    expect(hub.watch(viewer, 'patio', VENUE, 'AUTO')).toMatchObject({ online: false });
  });
});
