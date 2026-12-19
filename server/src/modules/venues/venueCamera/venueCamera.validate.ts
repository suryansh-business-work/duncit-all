import { z } from 'zod';
import { idField } from '@modules/venues/venueDevice/venueSmart.shared';
import {
  CAMERA_CODECS,
  CAMERA_FPS,
  CAMERA_KINDS,
  CAMERA_PATH_MAX,
  CAMERA_PURPOSES,
  CAMERA_TEXT_MAX,
  LINE_MIN_LENGTH,
  LINE_SIDES,
  OCCUPIED_AFTER_DEFAULT,
  VACANT_AFTER_DEFAULT,
  ZONES_MAX,
  ZONE_POINTS_MAX,
  ZONE_POINTS_MIN,
} from './venueCamera.constants';

/**
 * Input rules for camera sources. A network address must be on the venue's
 * own LAN, and nothing may carry a username or a password: a URL with
 * `user:pass@`, or a path or query with a password in it, is refused outright.
 */

const PRIVATE_IPV4 = [/^10\./, /^192\.168\./, /^172\.(1[6-9]|2\d|3[01])\./];
const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i;
const LAN_SUFFIXES = ['local', 'lan', 'home', 'internal', 'arpa'];
const PATH = /^\/[A-Za-z0-9/_\-.?=&%:]*$/;
/** Anywhere in the path, not only its query: some cameras write the sign-in into the path itself (/user=admin_password=…). */
const CREDENTIAL_WORDS = /[/?&_](user(name)?|pass(word)?|pwd|login|auth|token|key)=/i;
const SAFE_TEXT = /^[A-Za-z0-9 _.\-()#]*$/;

/** A private IPv4 address, or a host name that only resolves inside a LAN. */
export function isLanHost(host: string): boolean {
  if (IPV4.test(host)) return PRIVATE_IPV4.some((range) => range.test(host));
  const labels = host.split('.');
  if (!labels.every((label) => LABEL.test(label))) return false;
  return labels.length === 1 || LAN_SUFFIXES.includes(labels[labels.length - 1].toLowerCase());
}

/** A stream path with nothing that signs in: no `@`, no scheme, no user or password parameter. */
export const isCleanPath = (path: string): boolean =>
  PATH.test(path) && !path.includes('@') && !path.includes('://') && !CREDENTIAL_WORDS.test(path);

const port = (label: string) =>
  z
    .number({ error: `Enter the ${label}` })
    .int({ error: `Enter the ${label} as a whole number` })
    .min(1, { error: `The ${label} is between 1 and 65535` })
    .max(65535, { error: `The ${label} is between 1 and 65535` });

const safeText = (label: string) =>
  z
    .string()
    .trim()
    .max(CAMERA_TEXT_MAX, { error: `Use at most ${CAMERA_TEXT_MAX} characters for the ${label}` })
    .regex(SAFE_TEXT, { error: `Use letters, numbers and spaces for the ${label}` })
    .default('');

export const networkSchema = z.object({
  host: z
    .string({ error: 'Enter the camera address' })
    .trim()
    .min(1, { error: 'Enter the camera address' })
    .max(253, { error: 'Enter the camera address' })
    .refine(isLanHost, { error: 'Use the camera’s address on the venue network (for example 192.168.1.20) without a username or password' }),
  port: port('port').default(554),
  path: z
    .string()
    .trim()
    .max(CAMERA_PATH_MAX, { error: `Use at most ${CAMERA_PATH_MAX} characters for the stream path` })
    .default('/')
    .refine(isCleanPath, { error: 'Enter the stream path without a username or password, starting with /' }),
  onvif_port: port('ONVIF port').nullish(),
  channel: z.number().int().min(1, { error: 'The channel is between 1 and 256' }).max(256, { error: 'The channel is between 1 and 256' }).nullish(),
  recorder_name: safeText('recorder name'),
  profile: safeText('profile'),
  codec: z.enum(CAMERA_CODECS, { error: 'Choose H264, H265 or MJPEG' }).nullish(),
  width: z.number().int().min(160, { error: 'Enter a width from 160 to 7680' }).max(7680, { error: 'Enter a width from 160 to 7680' }).nullish(),
  height: z.number().int().min(120, { error: 'Enter a height from 120 to 4320' }).max(4320, { error: 'Enter a height from 120 to 4320' }).nullish(),
  fps: z.number().int().min(1, { error: 'Enter a frame rate from 1 to 60' }).max(60, { error: 'Enter a frame rate from 1 to 60' }).nullish(),
});

const text = (label: string, min: number) =>
  z
    .string({ error: `Name the ${label}` })
    .trim()
    .min(min, { error: `Name the ${label}` })
    .max(CAMERA_TEXT_MAX, { error: `Use at most ${CAMERA_TEXT_MAX} characters for the ${label}` });

export const sourceSchema = z.object({
  id: idField('Choose a camera').nullish(),
  venue_id: idField('Choose a venue'),
  name: text('camera', 1),
  area: text('area', 0).default(''),
  kind: z.enum(CAMERA_KINDS, { error: 'Choose the kind of camera' }),
  purpose: z.enum(CAMERA_PURPOSES, { error: 'Choose what the camera watches' }),
  capture_device_id: idField('Choose the camera phone').nullish(),
  processor_device_id: idField('Choose the AI processor').nullish(),
  network: networkSchema.nullish(),
  is_primary: z.boolean().default(false),
});
export type SourceInput = z.input<typeof sourceSchema>;

/** What a pairing code may say about the camera its phone will be (venueCamera.paired): the rest follows from the phone. */
export const pairedCameraSchema = sourceSchema.pick({ name: true, area: true, purpose: true });

const unit = (label: string) =>
  z.number({ error: `Enter ${label}` }).min(0, { error: `${label} is inside the frame (0 to 1)` }).max(1, { error: `${label} is inside the frame (0 to 1)` });

export const lineSchema = z
  .object({ x1: unit('x1'), y1: unit('y1'), x2: unit('x2'), y2: unit('y2'), in_side: z.enum(LINE_SIDES, { error: 'Choose which side is in' }) })
  .refine((line) => Math.hypot(line.x2 - line.x1, line.y2 - line.y1) >= LINE_MIN_LENGTH, {
    error: 'Draw a longer counting line',
    path: ['x2'],
  });

export const zonesSchema = z
  .array(
    z.object({
      table_id: idField('Choose a table'),
      polygon: z
        .array(z.object({ x: unit('x'), y: unit('y') }))
        .min(ZONE_POINTS_MIN, { error: `A zone has at least ${ZONE_POINTS_MIN} corners` })
        .max(ZONE_POINTS_MAX, { error: `A zone has at most ${ZONE_POINTS_MAX} corners` }),
      occupied_after_sec: z.number().int().min(5, { error: 'Wait 5 to 600 seconds' }).max(600, { error: 'Wait 5 to 600 seconds' }).default(OCCUPIED_AFTER_DEFAULT),
      vacant_after_sec: z.number().int().min(10, { error: 'Wait 10 to 1800 seconds' }).max(1800, { error: 'Wait 10 to 1800 seconds' }).default(VACANT_AFTER_DEFAULT),
    })
  )
  .max(ZONES_MAX, { error: `At most ${ZONES_MAX} tables per camera` })
  .refine((zones) => new Set(zones.map((zone) => zone.table_id)).size === zones.length, { error: 'Each table may have one zone per camera' });

export const settingsSchema = z.object({
  fps: z
    .number({ error: 'Choose 5, 10 or 15 frames a second' })
    .refine((fps) => (CAMERA_FPS as readonly number[]).includes(fps), { error: 'Choose 5, 10 or 15 frames a second' }),
  save_clips: z.boolean().default(false),
  microphone: z.boolean().default(false),
  auto_reconnect: z.boolean().default(true),
  sync_counts_only: z.boolean().default(true),
});
