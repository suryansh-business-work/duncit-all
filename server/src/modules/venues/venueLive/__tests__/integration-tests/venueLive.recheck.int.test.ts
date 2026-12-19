/**
 * The same questions asked again while a live connection lasts, run by hand
 * here instead of waiting for the half-minute timer: time up, switched off,
 * plan ended, camera deleted, phone removed.
 */
import { makeVenue, pairDevice, putOnPlan, setVenueSmartFlags, type SmartVenue } from '@modules/venues/venueDevice/__tests__/smartTestKit';
import { VenueDeviceModel } from '@modules/venues/venueDevice/venueDevice.model';
import { logs } from '@observability/log';
import { VENUE_LIVE_LIMITS } from '../../venueLive.constants';
import { venueLiveHub, type LivePeer } from '../../venueLive.hub';
import { recheck } from '../../venueLive.socket';
import { VenueLiveSettingsModel } from '../../venueLiveSettings.model';
import { cameraPhone, onDevice, ownerToken, person, removeCamera } from '../liveTestKit';
import { eventually, liveServer, recheckTimers } from '../socketTestKit';

let seq = 0;
const peer = () => {
  seq += 1;
  const told: unknown[][] = [];
  const self: LivePeer = { id: `peer-${seq}`, open: true, send: (...sent) => told.push(sent), sendPicture: () => undefined };
  return { self, told };
};

const stopped = (cameraId: string, reason: string) => ['stopped', { camera_id: cameraId, reason }];

async function watched(venue: SmartVenue) {
  const { cameraId } = await cameraPhone(venue);
  const viewer = peer();
  venueLiveHub.watch(viewer.self, cameraId, venue.venueId, 'AUTO');
  return { cameraId, ...viewer, again: () => recheck(viewer.self, person(venue.owner)) };
}

beforeEach(() => setVenueSmartFlags(true));
afterEach(() => jest.restoreAllMocks());

describe('a viewer that goes on watching', () => {
  it('is left alone while it may, and stopped after ten minutes', async () => {
    const { self, told, cameraId, again } = await watched(await makeVenue());
    const watchedFor = jest.spyOn(venueLiveHub, 'watchedFor').mockReturnValue(VENUE_LIVE_LIMITS.watchMs - 1);
    await again();
    expect(told).toEqual([]);
    watchedFor.mockReturnValue(VENUE_LIVE_LIMITS.watchMs);
    await again();
    expect(told).toEqual([stopped(cameraId, 'timeUp')]);
    expect(venueLiveHub.camerasOf(self).watching).toEqual([]);
  });

  it('is stopped when live view was switched off and this server was never told', async () => {
    const venue = await makeVenue();
    const { told, cameraId, again } = await watched(venue);
    await VenueLiveSettingsModel.create({ venue_id: venue.venueId, mode: 'OFF' });
    await again();
    expect(told).toEqual([stopped(cameraId, 'off')]);
  });

  it('is stopped when the plan ended, and when the camera was deleted', async () => {
    const venue = await makeVenue();
    const first = await watched(venue);
    await putOnPlan(venue.venueId, 'AI_SMART_PLUS', -1);
    await first.again();
    expect(first.told).toEqual([stopped(first.cameraId, 'refused')]);
    await putOnPlan(venue.venueId);
    const second = await watched(venue);
    await removeCamera(venue, second.cameraId);
    await second.again();
    expect(second.told).toEqual([stopped(second.cameraId, 'gone')]);
  });

  it('is not told about a camera it left while the others were being checked', async () => {
    const venue = await makeVenue();
    const { self, told, cameraId, again } = await watched(venue);
    const patio = await cameraPhone(venue, 'Patio');
    venueLiveHub.watch(self, patio.cameraId, venue.venueId, 'AUTO');
    await removeCamera(venue, patio.cameraId);
    const checking = again();
    venueLiveHub.unwatch(self, patio.cameraId);
    await checking;
    expect(told).toEqual([]);
    expect(venueLiveHub.camerasOf(self).watching).toEqual([cameraId]);
  });
});

describe('a phone that goes on filming', () => {
  it('is left alone while it may, and told to stop once it was removed', async () => {
    const venue = await makeVenue();
    const { cameraId, session, deviceId } = await cameraPhone(venue);
    const phone = peer();
    venueLiveHub.publish(phone.self, cameraId, null);
    phone.told.length = 0;
    await recheck(phone.self, onDevice(session));
    expect(phone.told).toEqual([]);
    await VenueDeviceModel.updateOne({ _id: deviceId }, { $set: { revoked_at: new Date() } });
    await recheck(phone.self, onDevice(session));
    expect(phone.told).toEqual([stopped(cameraId, 'refused')]);
    expect(venueLiveHub.camerasOf(phone.self).running).toEqual([]);
  });
});

describe('the half-minute timer of a connection', () => {
  const server = liveServer();

  beforeAll(() => server.start());
  afterAll(() => server.stop());
  afterEach(() => server.hangUp());

  it('asks again for as long as the connection lasts, and logs a check that failed', async () => {
    const timers = jest.spyOn(globalThis, 'setInterval');
    const cleared = jest.spyOn(globalThis, 'clearInterval');
    const failed = jest.spyOn(logs.server, 'error').mockImplementation(() => undefined);
    const venue = await makeVenue();
    const { cameraId } = await cameraPhone(venue);
    const manager = await pairDevice(venue, 'MANAGER');
    const viewer = await server.open({ deviceSession: manager.session });
    const [check] = recheckTimers(timers);
    expect(await viewer.ask('watch', { camera_id: cameraId })).toMatchObject({ ok: true });

    jest.spyOn(venueLiveHub, 'camerasOf').mockImplementationOnce(() => {
      throw new Error('broken');
    });
    check.run();
    await eventually(() => failed.mock.calls.length > 0);
    expect(failed).toHaveBeenCalledWith('venue-live', 'recheck', { error: expect.objectContaining({ message: 'broken' }) });
    expect(viewer.socket.connected).toBe(true);

    await VenueDeviceModel.updateOne({ _id: manager.deviceId }, { $set: { revoked_at: new Date() } });
    check.run();
    expect(await viewer.next('stopped')).toEqual({ camera_id: cameraId, reason: 'refused' });

    viewer.socket.disconnect();
    await eventually(() => cleared.mock.calls.some(([timer]) => timer === check.timer));
  });

  it('starts one per connection', async () => {
    const timers = jest.spyOn(globalThis, 'setInterval');
    const venue = await makeVenue();
    await server.open({ token: ownerToken(venue) });
    await server.open({ token: ownerToken(venue) });
    expect(recheckTimers(timers)).toHaveLength(2);
  });
});
