/**
 * The live view over its real socket: a socket.io server on localhost, the
 * phone and the viewers as real clients, and the in-memory database. Covers
 * who may connect, watching and running a camera, and both sides leaving.
 */
import { Types } from 'mongoose';
import * as guard from '@modules/platform/rateLimit/rateLimit.guard';
import { makeVenue, pairDevice, setVenueSmartFlags } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueCameraSourceModel } from '@modules/venues/venueCamera/venueCameraSource.model';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { venueLivePictureUri, watchVenueCamera } from '../../../../../../../packages/utils/src/venue-live-viewer';
import * as access from '../../venueLive.access';
import { VENUE_LIVE_LIMITS, VENUE_LIVE_MAX_PER_SOCKET } from '../../venueLive.constants';
import { venueLiveResolvers } from '../../venueLive.resolver';
import { cameraPhone, ownerToken, removeCamera } from '../liveTestKit';
import { eventually, liveServer, type LiveClient } from '../socketTestKit';

const server = liveServer();
const LAN = { host: '192.168.1.9', port: 8123, key: 'ab'.repeat(32) };
const PICTURE = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

/** A venue with a running camera: its phone connected and publishing. */
async function filming(lan: typeof LAN | null = LAN) {
  const venue = await makeVenue();
  const camera = await cameraPhone(venue);
  const phone = await server.open({ deviceSession: camera.session });
  expect(await phone.ask('publish', { camera_id: camera.cameraId, lan })).toEqual({ ok: true });
  expect(await phone.next('demand')).toEqual({ camera_id: camera.cameraId, watching: 0, relay: false });
  return { venue, camera, cameraId: camera.cameraId, phone };
}

const asOwner = (venue: Parameters<typeof ownerToken>[0]) => server.open({ token: ownerToken(venue) });

/** Films until somebody has the picture: a picture a busy connection cannot take is dropped, never queued. */
const film = (phone: LiveClient, cameraId: string, seen: () => boolean) =>
  eventually(() => {
    phone.say('frame', cameraId, PICTURE);
    return seen();
  }, 130);

/** The next check of this kind waits until the test lets it finish. */
function holdCheck(kind: 'mayWatch' | 'mayPublish') {
  const real = access[kind] as (...args: unknown[]) => Promise<unknown>;
  let begin: () => void = () => undefined;
  let release: () => void = () => undefined;
  let checked: Promise<unknown> = Promise.resolve();
  const started = new Promise<void>((resolve) => {
    begin = resolve;
  });
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  (jest.spyOn(access, kind) as unknown as jest.SpyInstance<Promise<unknown>, unknown[]>).mockImplementationOnce((...args) => {
    checked = held.then(() => real(...args));
    begin();
    return checked;
  });
  const finish = async () => {
    release();
    await checked;
    // What follows the check (joining the hub, then leaving it) takes no more than a turn of the loop.
    await new Promise((resolve) => setImmediate(resolve));
  };
  return { started, finish };
}

const refusedOpen = (auth: Record<string, unknown>) =>
  server.open(auth).then(
    () => 'connected',
    (error: Error) => error.message
  );

beforeAll(() => server.start());
afterAll(() => server.stop());
beforeEach(() => setVenueSmartFlags(true));
afterEach(async () => {
  await server.hangUp();
  jest.restoreAllMocks();
});

describe('who may connect', () => {
  it('a signed-in person or a paired device, and nobody else', async () => {
    const venue = await makeVenue();
    const phone = await pairDevice(venue, 'CAMERA');
    expect((await asOwner(venue)).socket.connected).toBe(true);
    expect((await server.open({ deviceSession: phone.session })).socket.connected).toBe(true);
    expect(await refusedOpen({})).toBe('UNAUTHENTICATED');
    expect(await refusedOpen({ token: 'nonsense' })).toBe('UNAUTHENTICATED');
    expect(await refusedOpen({ token: phone.session })).toBe('UNAUTHENTICATED');
    await VenueDeviceModel.updateOne({ _id: phone.deviceId }, { $set: { revoked_at: new Date() } });
    expect(await refusedOpen({ deviceSession: phone.session })).toBe('UNAUTHENTICATED');
  });

  it('only as often as any other socket may be opened', async () => {
    const venue = await makeVenue();
    jest.spyOn(guard, 'socketAllowed').mockResolvedValueOnce({ allowed: false } as Awaited<ReturnType<typeof guard.socketAllowed>>);
    expect(await refusedOpen({ token: ownerToken(venue) })).toBe('RATE_LIMITED');
  });
});

describe('watching', () => {
  it('gives the venue the phone’s place on its Wi-Fi, and passes pictures on only when asked', async () => {
    const { venue, cameraId, phone } = await filming();
    const owner = await asOwner(venue);
    const manager = await server.open({ deviceSession: (await pairDevice(venue, 'MANAGER')).session });
    const state = { camera_id: cameraId, online: true, relay_allowed: true, lan: LAN };
    expect(await owner.ask('watch', { camera_id: cameraId })).toEqual({ ok: true, state });
    expect(await manager.ask('watch', { camera_id: ` ${cameraId} ` })).toEqual({ ok: true, state });
    expect(await phone.next('demand')).toMatchObject({ watching: 1, relay: false });
    expect(await phone.next('demand')).toMatchObject({ watching: 2, relay: false });
    owner.say('relay', { camera_id: cameraId, on: true });
    expect(await phone.next('demand')).toMatchObject({ watching: 2, relay: true });
    let pictures: unknown[] = [];
    owner.socket.on('frame', (...picture: unknown[]) => {
      pictures = picture;
    });
    phone.say('frame', cameraId, PICTURE.toString('base64'));
    phone.say('frame', 42, PICTURE);
    await film(phone, cameraId, () => pictures.length > 0);
    expect(pictures[0]).toBe(cameraId);
    expect(Buffer.compare(pictures[1] as Buffer, PICTURE)).toBe(0);
    expect(manager.waiting()).toEqual([]);
    owner.say('unwatch', { camera_id: cameraId });
    expect(await phone.next('demand')).toEqual({ camera_id: cameraId, watching: 1, relay: false });
  });

  it('shows a live picture in the apps’ own viewer, all the way from the phone', async () => {
    const { venue, cameraId, phone } = await filming(null);
    const owner = await asOwner(venue);
    const views: string[] = [];
    const pictures: string[] = [];
    const watching = watchVenueCamera<string>({
      socket: owner.socket,
      cameraId,
      read: venueLivePictureUri,
      onView: (view) => views.push(`${view.status}:${view.path}`),
      onFrame: (picture) => pictures.push(picture),
    });
    await film(phone, cameraId, () => pictures.length > 0);
    expect(pictures[0]).toBe(`data:image/jpeg;base64,${PICTURE.toString('base64')}`);
    expect(views).toEqual(['loading:SERVER', 'live:SERVER']);
    await venueLiveResolvers.Mutation.setVenueLiveMode({}, { venue_id: venue.venueId, mode: 'OFF' }, venue.owner);
    await eventually(() => views.includes('off:null'));
    watching.stop();
  });

  it('is refused with the reason the screen words', async () => {
    const { venue, cameraId } = await filming();
    const owner = await asOwner(venue);
    const stranger = await asOwner(await makeVenue('Other cafe'));
    expect(await stranger.ask('watch', { camera_id: cameraId })).toEqual({ ok: false, reason: 'refused' });
    expect(await owner.ask('watch', { camera_id: new Types.ObjectId().toHexString() })).toEqual({ ok: false, reason: 'gone' });
    expect(await owner.ask('watch', { camera_id: 'nope' })).toEqual({ ok: false, reason: 'gone' });
    await venueLiveResolvers.Mutation.setVenueLiveMode({}, { venue_id: venue.venueId, mode: 'OFF' }, venue.owner);
    expect(await owner.ask('watch', { camera_id: cameraId })).toEqual({ ok: false, reason: 'off' });
  });

  it('stops when asking again is refused', async () => {
    const { venue, cameraId, phone } = await filming();
    const owner = await asOwner(venue);
    await owner.ask('watch', { camera_id: cameraId });
    expect(await phone.next('demand')).toMatchObject({ watching: 1 });
    await removeCamera(venue, cameraId);
    expect(await owner.ask('watch', { camera_id: cameraId })).toEqual({ ok: false, reason: 'gone' });
    expect(await phone.next('demand')).toMatchObject({ watching: 0 });
  });

  it('is busy for a fifth viewer of a camera', async () => {
    const { venue, cameraId } = await filming();
    for (let at = 0; at < VENUE_LIVE_LIMITS.maxViewers; at += 1) {
      expect(await (await asOwner(venue)).ask('watch', { camera_id: cameraId })).toMatchObject({ ok: true });
    }
    expect(await (await asOwner(venue)).ask('watch', { camera_id: cameraId })).toEqual({ ok: false, reason: 'busy' });
  });

  it('is busy past eight cameras on one connection, and so is running them', async () => {
    const venue = await makeVenue();
    const box = await pairDevice(venue, 'PROCESSOR');
    const rows = await VenueCameraSourceModel.insertMany(
      Array.from({ length: VENUE_LIVE_MAX_PER_SOCKET + 1 }, (_, at) => ({
        venue_id: venue.venueId,
        name: `Camera ${at}`,
        kind: 'IP',
        purpose: 'TABLES',
        processor_device_id: box.deviceId,
      }))
    );
    const owner = await asOwner(venue);
    const processor = await server.open({ deviceSession: box.session });
    const ids = rows.map((row) => row._id.toHexString());
    const last = ids.pop();
    for (const id of ids) {
      expect(await owner.ask('watch', { camera_id: id })).toMatchObject({ ok: true });
      expect(await processor.ask('publish', { camera_id: id })).toEqual({ ok: true });
    }
    expect(await owner.ask('watch', { camera_id: last })).toEqual({ ok: false, reason: 'busy' });
    expect(await processor.ask('publish', { camera_id: last })).toEqual({ ok: false, reason: 'busy' });
  });

  it('answers nothing to an ask that wants no answer, and ignores messages that make no sense', async () => {
    const { venue, cameraId, phone } = await filming();
    const owner = await asOwner(venue);
    owner.say('watch', { camera_id: cameraId });
    expect(await phone.next('demand')).toMatchObject({ watching: 1 });
    owner.say('relay', { camera_id: cameraId });
    owner.say('relay', null);
    owner.say('unwatch', { camera_id: 'nope' });
    owner.say('unwatch');
    await owner.handled();
    owner.say('relay', { camera_id: cameraId, on: true });
    expect(await phone.next('demand')).toMatchObject({ watching: 1, relay: true });
  });
});

describe('running a camera', () => {
  it('is for its own phone, never a person or another phone', async () => {
    const { venue, cameraId } = await filming();
    const patio = await cameraPhone(venue, 'Patio');
    const other = await server.open({ deviceSession: patio.session });
    const owner = await asOwner(venue);
    expect(await other.ask('publish', { camera_id: cameraId })).toEqual({ ok: false, reason: 'refused' });
    expect(await owner.ask('publish', { camera_id: cameraId })).toEqual({ ok: false, reason: 'refused' });
    expect(await owner.ask('watch', { camera_id: cameraId })).toMatchObject({ state: { online: true, lan: LAN } });
  });

  it('takes a place on the venue’s own network with a full key, and nothing else', async () => {
    const { cameraId, phone } = await filming();
    const wrong = [
      { ...LAN, host: '8.8.8.8' },
      { ...LAN, host: 'phone.local' },
      { ...LAN, port: 0 },
      { ...LAN, key: 'abcd' },
      { ...LAN, key: 'zz'.repeat(32) },
    ];
    for (const lan of wrong) expect(await phone.ask('publish', { camera_id: cameraId, lan })).toEqual({ ok: false, reason: 'gone' });
  });

  it('shows its viewers when it moves, stops, and is refused again', async () => {
    const { venue, camera, cameraId, phone } = await filming();
    const owner = await asOwner(venue);
    await owner.ask('watch', { camera_id: cameraId });
    const moved = { ...LAN, host: '192.168.1.77' };
    await phone.ask('publish', { camera_id: cameraId, lan: moved });
    expect(await owner.next('state')).toMatchObject({ online: true, lan: moved });
    phone.say('unpublish', { camera_id: cameraId });
    expect(await owner.next('state')).toMatchObject({ online: false, lan: null });
    await phone.ask('publish', { camera_id: cameraId, lan: LAN });
    expect(await owner.next('state')).toMatchObject({ online: true });
    await VenueDeviceModel.updateOne({ _id: camera.deviceId }, { $set: { revoked_at: new Date() } });
    expect(await phone.ask('publish', { camera_id: cameraId, lan: LAN })).toEqual({ ok: false, reason: 'refused' });
    expect(await owner.next('state')).toMatchObject({ online: false });
  });
});

describe('leaving', () => {
  it('a phone that drops off shows its camera as off; a viewer that drops off is no longer filmed for', async () => {
    const { venue, camera, cameraId, phone } = await filming();
    const owner = await asOwner(venue);
    await owner.ask('watch', { camera_id: cameraId });
    phone.socket.disconnect();
    expect(await owner.next('state')).toMatchObject({ online: false });
    const back = await server.open({ deviceSession: camera.session });
    await back.ask('publish', { camera_id: cameraId });
    expect(await back.next('demand')).toMatchObject({ watching: 1 });
    expect(await owner.next('state')).toMatchObject({ online: true, lan: null });
    owner.socket.disconnect();
    expect(await back.next('demand')).toMatchObject({ watching: 0, relay: false });
  });

  it('a screen closed while its ask is still being checked does not go on watching', async () => {
    const { venue, cameraId, phone } = await filming();
    const owner = await asOwner(venue);
    const asked = owner.ask('watch', { camera_id: cameraId });
    owner.say('unwatch', { camera_id: cameraId });
    expect(await asked).toMatchObject({ ok: true });
    await owner.handled();
    expect(await phone.next('demand')).toMatchObject({ watching: 1 });
    expect(await phone.next('demand')).toMatchObject({ watching: 0 });
  });

  it('a connection that drops while its ask is still being checked neither watches nor takes the camera over', async () => {
    const { venue, camera, cameraId, phone } = await filming();
    const watcher = await asOwner(venue);
    const second = await server.open({ deviceSession: camera.session });
    const asks = [
      { client: watcher, event: 'watch', check: holdCheck('mayWatch') },
      { client: second, event: 'publish', check: holdCheck('mayPublish') },
    ];
    for (const { client, event, check } of asks) {
      const { id } = client.socket;
      client.say(event, { camera_id: cameraId });
      await check.started;
      client.socket.disconnect();
      await eventually(() => !server.holds(String(id)));
      await check.finish();
    }
    // Still the first phone's camera, with nobody left watching it.
    const late = await asOwner(venue);
    expect(await late.ask('watch', { camera_id: cameraId })).toMatchObject({ state: { online: true, lan: LAN } });
    await eventually(() => phone.waiting().some(([event]) => event === 'demand'));
    expect(phone.waiting().filter(([event]) => event === 'demand').pop()?.[1]).toMatchObject({ watching: 1 });
  });
});
