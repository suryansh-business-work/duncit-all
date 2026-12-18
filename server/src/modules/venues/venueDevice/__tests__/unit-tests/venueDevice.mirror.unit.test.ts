/**
 * The apps read @duncit/utils' copy of the device roles and powers to decide
 * which buttons to draw. This pins that copy to the server's, so a role or
 * power added on one side and forgotten on the other fails here.
 */
import * as client from '../../../../../../../packages/utils/src/venue-devices';
import * as server from '../../venueDevice.constants';

describe('the @duncit/utils mirror of the device rules', () => {
  it('has the same roles, powers and role powers', () => {
    expect(client.VENUE_DEVICE_ROLES).toEqual(server.VENUE_DEVICE_ROLES);
    expect(client.VENUE_DEVICE_POWER_KEYS).toEqual(server.VENUE_DEVICE_POWER_KEYS);
    expect(client.VENUE_DEVICE_POWERS).toEqual(server.VENUE_DEVICE_POWERS);
  });

  it('files the staff screens apart from the local AI devices (the apps read each device\'s group from the server)', () => {
    expect(server.VENUE_DEVICE_ROLES.filter((role) => server.VENUE_DEVICE_GROUP[role] === 'LOCAL_AI')).toEqual(['CAMERA', 'PROCESSOR']);
    expect(server.VENUE_DEVICE_ROLES.filter((role) => server.VENUE_DEVICE_GROUP[role] === 'MANAGEMENT')).toEqual(['MANAGER', 'REGISTER', 'KITCHEN']);
  });

  it('has the same error codes, QR prefix, code lifetime and online window', () => {
    expect(client.VENUE_DEVICE_SESSION_ENDED).toBe(server.VENUE_DEVICE_SESSION_ENDED);
    expect(client.VENUE_DEVICE_FORBIDDEN).toBe(server.VENUE_DEVICE_FORBIDDEN);
    expect(client.VENUE_PAIRING_CODE_INVALID).toBe(server.VENUE_PAIRING_CODE_INVALID);
    expect(client.VENUE_PAIRING_LOCKED).toBe(server.VENUE_PAIRING_LOCKED);
    expect(client.VENUE_PAIRING_QR_PREFIX).toBe(server.PAIRING_QR_PREFIX);
    expect(client.VENUE_PAIRING_CODE_TTL_SECONDS).toBe(server.PAIRING_CODE_TTL_SECONDS);
    expect(client.VENUE_DEVICE_ONLINE_WINDOW_MINUTES).toBe(server.DEVICE_ONLINE_WINDOW_MINUTES);
  });

  it('answers the same can-do for every role and power', () => {
    for (const role of server.VENUE_DEVICE_ROLES) {
      for (const power of server.VENUE_DEVICE_POWER_KEYS) {
        expect([role, power, client.venueDeviceCan(role, power)]).toEqual([role, power, server.deviceRoleCan(role, power)]);
      }
    }
  });

  it('keeps the camera report power to camera and processor devices, and away from people', () => {
    const reporters = server.VENUE_DEVICE_ROLES.filter((role) => server.deviceRoleCan(role, 'CAMERA_REPORT'));
    expect(reporters).toEqual(['CAMERA', 'PROCESSOR']);
    expect(server.deviceRoleCan('MANAGER', 'MANAGE_DEVICES')).toBe(true);
    expect(server.deviceRoleCan('REGISTER', 'MANAGE_DEVICES')).toBe(false);
  });
});
