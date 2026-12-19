import { describe, expect, it } from 'vitest';
import { joinedVenueCamera, nextVenueCameraName, VENUE_CAMERA_NAME_KEY, venueCameraPairingInput } from '../src/venue-camera-pairing';

describe('a phone that becomes a camera', () => {
  it('gets the first name that is free, whatever the case or the spaces around it', () => {
    const named = (...names: string[]) => names.map((name) => ({ name }));
    expect(nextVenueCameraName('Door camera', [])).toBe('Door camera');
    expect(nextVenueCameraName('Door camera', named('Kitchen'))).toBe('Door camera');
    expect(nextVenueCameraName('Door camera', named(' door CAMERA '))).toBe('Door camera 2');
    expect(nextVenueCameraName('Door camera', named('Door camera', 'Door camera 3', 'Door camera 2'))).toBe('Door camera 4');
  });

  it('carries its purpose and one name for the phone and the camera into the pairing', () => {
    expect(venueCameraPairingInput('v1', 'CAMERA', { name: 'Door camera', purpose: 'ENTRY' })).toEqual({
      venue_id: 'v1',
      role: 'CAMERA',
      device_name: 'Door camera',
      camera: { name: 'Door camera', purpose: 'ENTRY' },
    });
    expect(Object.keys(VENUE_CAMERA_NAME_KEY)).toEqual(['ENTRY', 'TABLES']);
  });

  it('is found as the camera that was not there before', () => {
    const before = [{ id: 'a' }, { id: 'b' }];
    expect(joinedVenueCamera(before, [{ id: 'b' }, { id: 'a' }])).toBeUndefined();
    expect(joinedVenueCamera(before, [{ id: 'b' }, { id: 'c' }])).toEqual({ id: 'c' });
    expect(joinedVenueCamera([], [{ id: 'a' }])).toEqual({ id: 'a' });
  });
});
