import { describe, expect, it } from 'vitest';
import utils from '../src/demos/utils';

/** The live view and camera pairing demos the Tech portal's Package Documentation runs. */

const demo = (id: string) => {
  const found = utils.demos.find((d) => d.id === id);
  if (!found?.compute) throw new Error(`no computed demo ${id}`);
  return { mock: found.mock as Record<string, unknown>, compute: found.compute };
};

describe('venue live demos', () => {
  it('watch takes the venue’s Wi-Fi first, then Duncit, and says what is wrong when neither may carry it', () => {
    const { mock, compute } = demo('venue-live-watch');
    expect(compute(mock)).toEqual({ states: ['loading (LAN)', 'live (LAN)'], askedOfDuncit: ['watch', 'unwatch'], spinner: false, watchAgain: false });
    expect(compute({ ...mock, sameWifi: false })).toEqual({
      states: ['loading (LAN)', 'loading (SERVER)'],
      askedOfDuncit: ['watch', 'relay', 'unwatch'],
      spinner: true,
      watchAgain: false,
    });
    expect(compute({ ...mock, sameWifi: false, mode: 'LOCAL_ONLY' })).toMatchObject({ states: ['loading (LAN)', 'needsWifi'], watchAgain: true });
    expect(compute({ ...mock, online: false })).toMatchObject({ states: ['cameraOff'] });
    expect(compute({ ...mock, mode: 'OFF' })).toMatchObject({ states: ['off'], watchAgain: true });
  });

  it('pairing names the new camera and finds it once its phone joined', () => {
    const { mock, compute } = demo('venue-camera-pairing');
    expect(compute(mock)).toEqual({
      nameKey: 'venueSmartCameras.cameras.add.names.door',
      sent: { venue_id: 'venue-1', role: 'CAMERA', device_name: 'Door camera 2', camera: { name: 'Door camera 2', purpose: 'ENTRY' } },
      joined: { id: 'cam-2', name: 'Door camera 2' },
    });
    expect(compute({ ...mock, purpose: 'TABLES', now: mock.before })).toMatchObject({ sent: { device_name: 'Tables camera' }, joined: null });
  });
});
