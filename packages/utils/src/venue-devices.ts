/**
 * Venue Smart's paired devices — the phones and tablets a venue joins to Venue
 * Studio (manager, register, kitchen, camera phone, AI processor) — and the
 * pairing code that joins them.
 *
 * Mirror of the server's `venueDevice.constants.ts`, pinned to it by the
 * server's venueDevice.mirror unit test. Who may do what is decided on the
 * server alone; the apps read this table only to decide which buttons to draw.
 * Framework-free: no labels here, only keys and rules.
 */

import { foodOrderErrorCode } from './venue-food';

/** Mirrors the server enum VenueDeviceRole. */
export type VenueDeviceRole = 'MANAGER' | 'REGISTER' | 'KITCHEN' | 'CAMERA' | 'PROCESSOR';

export const VENUE_DEVICE_ROLES: readonly VenueDeviceRole[] = ['MANAGER', 'REGISTER', 'KITCHEN', 'CAMERA', 'PROCESSOR'];

/** Mirrors the server enum VenueDevicePower. */
export type VenueDevicePower =
  | 'MANAGE_DEVICES'
  | 'MANAGE_TABLES'
  | 'VIEW_TABLES'
  | 'SET_TABLE_STATUS'
  | 'STAFF_TASKS'
  | 'MANAGE_CAMERAS'
  | 'CAMERA_REPORT'
  | 'VIEW_INSIGHTS'
  | 'BILLING'
  | 'TAKE_PAYMENTS'
  | 'CLOSE_SHIFT'
  | 'VIEW_ORDERS'
  | 'UPDATE_ORDER_STATUS';

export const VENUE_DEVICE_POWER_KEYS: readonly VenueDevicePower[] = [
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
];

/** What each role may do. A camera is never a cashier. */
export const VENUE_DEVICE_POWERS: Readonly<Record<VenueDeviceRole, readonly VenueDevicePower[]>> = {
  MANAGER: VENUE_DEVICE_POWER_KEYS.filter((power) => power !== 'CAMERA_REPORT'),
  REGISTER: ['VIEW_TABLES', 'SET_TABLE_STATUS', 'STAFF_TASKS', 'BILLING', 'TAKE_PAYMENTS', 'CLOSE_SHIFT', 'VIEW_ORDERS', 'UPDATE_ORDER_STATUS'],
  KITCHEN: ['VIEW_TABLES', 'VIEW_ORDERS', 'UPDATE_ORDER_STATUS'],
  CAMERA: ['CAMERA_REPORT'],
  PROCESSOR: ['CAMERA_REPORT'],
};

export type VenueDeviceGroup = 'MANAGEMENT' | 'LOCAL_AI';

/** The device list's two groups: management and orders, and the local AI devices. */
export const VENUE_DEVICE_GROUP: Readonly<Record<VenueDeviceRole, VenueDeviceGroup>> = {
  MANAGER: 'MANAGEMENT',
  REGISTER: 'MANAGEMENT',
  KITCHEN: 'MANAGEMENT',
  CAMERA: 'LOCAL_AI',
  PROCESSOR: 'LOCAL_AI',
};

/** A device seen within this many minutes is online. Apps heartbeat every minute. */
export const VENUE_DEVICE_ONLINE_WINDOW_MINUTES = 3;
export const VENUE_DEVICE_HEARTBEAT_MS = 60_000;
/** A pairing code works for five minutes. */
export const VENUE_PAIRING_CODE_TTL_SECONDS = 300;
export const VENUE_PAIRING_QR_PREFIX = 'duncitvenue://pair?code=';

/** Error codes the server answers. */
export const VENUE_DEVICE_SESSION_ENDED = 'VENUE_DEVICE_SESSION_ENDED';
export const VENUE_DEVICE_FORBIDDEN = 'VENUE_DEVICE_FORBIDDEN';
export const VENUE_PAIRING_CODE_INVALID = 'VENUE_PAIRING_CODE_INVALID';
export const VENUE_PAIRING_LOCKED = 'VENUE_PAIRING_LOCKED';

/** Whether a role may do something — for drawing buttons only; the server checks again. */
export const venueDeviceCan = (role: VenueDeviceRole, power: VenueDevicePower): boolean => VENUE_DEVICE_POWERS[role].includes(power);

/** A six-digit pairing code typed by hand, spaces and dashes ignored; null when it is not one. */
export function venuePairingCode(input: string | null | undefined): string | null {
  const digits = (input ?? '').replace(/[\s-]/g, '');
  return /^\d{6}$/.test(digits) ? digits : null;
}

/** The pairing code a scanned QR carries, or null for any other QR. */
export function venuePairingCodeFromQr(payload: string | null | undefined): string | null {
  const value = (payload ?? '').trim();
  return value.startsWith(VENUE_PAIRING_QR_PREFIX) ? venuePairingCode(value.slice(VENUE_PAIRING_QR_PREFIX.length)) : null;
}

/** True when a device call failed because the device was signed out (revoked, expired or removed): pair it again. */
export const isVenueDeviceSessionEnded = (error: unknown): boolean => foodOrderErrorCode(error) === VENUE_DEVICE_SESSION_ENDED;
