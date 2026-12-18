/**
 * Venue Smart's device list and pairing code as the owner sees them — the
 * order the jobs are offered in, each job's words, and how a pairing code and
 * its countdown read — shared by the Venue Studio app and the Partners portal.
 * Framework-free: copy KEYS only; each surface picks its own icons.
 */
import type { VenueDeviceRole } from './venue-devices';

/** A job in plain words: its name and one line on what it does. */
export interface VenueDeviceRoleCopy {
  labelKey: string;
  hintKey: string;
}

/** The jobs in the order the owner picks them: the everyday ones first. */
export const VENUE_DEVICE_ROLE_ORDER: readonly VenueDeviceRole[] = ['REGISTER', 'KITCHEN', 'CAMERA', 'MANAGER', 'PROCESSOR'];

export const VENUE_DEVICE_ROLE_COPY: Readonly<Record<VenueDeviceRole, VenueDeviceRoleCopy>> = {
  REGISTER: {
    labelKey: 'venueSmartCameras.devices.roles.register',
    hintKey: 'venueSmartCameras.devices.roles.registerHint',
  },
  KITCHEN: {
    labelKey: 'venueSmartCameras.devices.roles.kitchen',
    hintKey: 'venueSmartCameras.devices.roles.kitchenHint',
  },
  CAMERA: {
    labelKey: 'venueSmartCameras.devices.roles.camera',
    hintKey: 'venueSmartCameras.devices.roles.cameraHint',
  },
  MANAGER: {
    labelKey: 'venueSmartCameras.devices.roles.manager',
    hintKey: 'venueSmartCameras.devices.roles.managerHint',
  },
  PROCESSOR: {
    labelKey: 'venueSmartCameras.devices.roles.processor',
    hintKey: 'venueSmartCameras.devices.roles.processorHint',
  },
};

/** Whole seconds from `now` (ms) until `until` (an ISO instant), never below 0. */
export const venuePairingSecondsLeft = (until: string, now: number): number =>
  Math.max(0, Math.ceil((Date.parse(until) - now) / 1000));

/** Seconds as m:ss, the way a pairing code's countdown reads. */
export const venuePairingClock = (seconds: number): string =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** "123456" → "123 456": two halves read and type more easily. */
export const spacedVenuePairingCode = (code: string): string => `${code.slice(0, 3)} ${code.slice(3)}`;

/** "123456" → "1 2 3 4 5 6": what a screen reader says, digit by digit. */
export const spokenVenuePairingCode = (code: string): string => code.split('').join(' ');
