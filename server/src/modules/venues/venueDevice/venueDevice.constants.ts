/**
 * Venue Smart: the phones and tablets a venue pairs with Venue Studio, and
 * what each may do.
 *
 * This table is the only copy of the powers on the server. The client mirror
 * (`@duncit/utils` venue-devices.ts) only decides which buttons to draw; a test
 * pins the two in step. A camera is never a cashier: no power that touches a
 * bill or a payment is ever granted because a device films the room.
 */

export const VENUE_DEVICE_ROLES = ['MANAGER', 'REGISTER', 'KITCHEN', 'CAMERA', 'PROCESSOR'] as const;
export type VenueDeviceRole = (typeof VENUE_DEVICE_ROLES)[number];

export const VENUE_DEVICE_POWER_KEYS = [
  'MANAGE_DEVICES',
  'MANAGE_TABLES',
  'VIEW_TABLES',
  'SET_TABLE_STATUS',
  'STAFF_TASKS',
  'MANAGE_CAMERAS',
  'CAMERA_REPORT',
  'VIEW_INSIGHTS',
  'BILLING',
  'TAKE_PAYMENTS',
  'CLOSE_SHIFT',
  'VIEW_ORDERS',
  'UPDATE_ORDER_STATUS',
] as const;
export type VenueDevicePower = (typeof VENUE_DEVICE_POWER_KEYS)[number];

const MANAGER_POWERS: readonly VenueDevicePower[] = VENUE_DEVICE_POWER_KEYS.filter((power) => power !== 'CAMERA_REPORT');

export const VENUE_DEVICE_POWERS: Readonly<Record<VenueDeviceRole, readonly VenueDevicePower[]>> = {
  MANAGER: MANAGER_POWERS,
  REGISTER: ['VIEW_TABLES', 'SET_TABLE_STATUS', 'STAFF_TASKS', 'BILLING', 'TAKE_PAYMENTS', 'CLOSE_SHIFT', 'VIEW_ORDERS', 'UPDATE_ORDER_STATUS'],
  KITCHEN: ['VIEW_TABLES', 'VIEW_ORDERS', 'UPDATE_ORDER_STATUS'],
  CAMERA: ['CAMERA_REPORT'],
  PROCESSOR: ['CAMERA_REPORT'],
};

/** How the device list groups them: the staff's own screens, and the phones that run the on-device AI. */
export type VenueDeviceGroup = 'MANAGEMENT' | 'LOCAL_AI';
export const VENUE_DEVICE_GROUP: Readonly<Record<VenueDeviceRole, VenueDeviceGroup>> = {
  MANAGER: 'MANAGEMENT',
  REGISTER: 'MANAGEMENT',
  KITCHEN: 'MANAGEMENT',
  CAMERA: 'LOCAL_AI',
  PROCESSOR: 'LOCAL_AI',
};

export const VENUE_DEVICE_PLATFORMS = ['ANDROID', 'IOS', 'WEB', 'OTHER'] as const;
export type VenueDevicePlatform = (typeof VENUE_DEVICE_PLATFORMS)[number];

/** A paired device stays signed in this long; a heartbeat in its last month hands it a fresh session. */
export const DEVICE_SESSION_TTL_SECONDS = 180 * 24 * 60 * 60;
export const DEVICE_SESSION_RENEW_WITHIN_SECONDS = 30 * 24 * 60 * 60;

/** A device seen within this many minutes counts as online. Apps send a heartbeat every minute. */
export const DEVICE_ONLINE_WINDOW_MINUTES = 3;

/** A pairing code lives five minutes and may be looked at a handful of times. */
export const PAIRING_CODE_TTL_SECONDS = 5 * 60;
export const PAIRING_CODE_MAX_ATTEMPTS = 10;
/** A caller (IP or device) that gets this many wrong codes in the window is refused until it ends. */
export const PAIRING_CALLER_MAX_FAILURES = 10;
export const PAIRING_CALLER_WINDOW_SECONDS = 15 * 60;
export const PAIRING_QR_PREFIX = 'duncitvenue://pair?code=';
export const PAIRING_CODE_PATTERN = /^\d{6}$/;

export const DEVICE_NAME_MAX = 60;
export const DEVICE_MODEL_MAX = 80;

/** The answer a device gets once its session has ended: expired, revoked, or the device removed. */
export const VENUE_DEVICE_SESSION_ENDED = 'VENUE_DEVICE_SESSION_ENDED';
/** A device asking for something its role may not do, or for another venue. */
export const VENUE_DEVICE_FORBIDDEN = 'VENUE_DEVICE_FORBIDDEN';
/** A pairing code that is wrong, used, declined, replaced or expired — one answer for all of them. */
export const VENUE_PAIRING_CODE_INVALID = 'VENUE_PAIRING_CODE_INVALID';
/** Too many wrong codes from one caller: wait for the window to pass. */
export const VENUE_PAIRING_LOCKED = 'VENUE_PAIRING_LOCKED';

export const DEVICE_LOG = 'venue-device';

export const deviceRoleCan = (role: VenueDeviceRole, power: VenueDevicePower): boolean => VENUE_DEVICE_POWERS[role].includes(power);
