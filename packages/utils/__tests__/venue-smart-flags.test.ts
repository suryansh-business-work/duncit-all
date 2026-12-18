import { describe, expect, it } from 'vitest';
import {
  VENUE_SMART_FLAGS,
  anyVenueCameraOn,
  venueCameraFlag,
  venueSmartFlagReader,
  type VenueSmartFlagKey,
} from '../src/venue-smart-flags';

describe('venue smart flags', () => {
  it('names every key venue_smart_*', () => {
    for (const key of Object.values(VENUE_SMART_FLAGS)) expect(key).toMatch(/^venue_smart_[a-z_]+$/);
  });

  it('reads the effective state, and counts a missing flag or a loading list as off', () => {
    const isOn = venueSmartFlagReader([
      { key: VENUE_SMART_FLAGS.POS, enabled: true },
      { key: VENUE_SMART_FLAGS.TABLES, enabled: false },
    ]);
    expect(isOn(VENUE_SMART_FLAGS.POS)).toBe(true);
    expect(isOn(VENUE_SMART_FLAGS.TABLES)).toBe(false);
    expect(isOn(VENUE_SMART_FLAGS.REPORTS)).toBe(false);
    expect(venueSmartFlagReader(undefined)(VENUE_SMART_FLAGS.POS)).toBe(false);
  });

  it('gates phone cameras and every network camera kind on their own flag', () => {
    expect(venueCameraFlag('PHONE')).toBe(VENUE_SMART_FLAGS.PHONE_CAMERAS);
    expect(venueCameraFlag('IP')).toBe(VENUE_SMART_FLAGS.NETWORK_CAMERAS);
    expect(venueCameraFlag('RTSP')).toBe(VENUE_SMART_FLAGS.NETWORK_CAMERAS);
    expect(venueCameraFlag('NVR_CHANNEL')).toBe(VENUE_SMART_FLAGS.NETWORK_CAMERAS);
  });

  it('shows Cameras while either camera kind is on, and hides it when both are off', () => {
    const only = (on: VenueSmartFlagKey | null) => (flag: VenueSmartFlagKey) => flag === on;
    expect(anyVenueCameraOn(only(VENUE_SMART_FLAGS.PHONE_CAMERAS))).toBe(true);
    expect(anyVenueCameraOn(only(VENUE_SMART_FLAGS.NETWORK_CAMERAS))).toBe(true);
    expect(anyVenueCameraOn(only(null))).toBe(false);
  });
});
