import { z } from 'zod';
import { readVenueStreamPath, venueStreamBrands, venueStreamPathForChannel, type VenueCameraKind, type VenueSmartCameraPurpose } from '@duncit/utils';

import type { Translate } from './translate';
import {
  isCameraCredentialPair,
  isCleanCameraPath,
  isLanCameraHost,
  isNumberBetween,
  toVenueCameraInput,
  VENUE_CAMERA_TEXT_MAX,
  venueCameraChannels,
  type AddVenueCameraValues,
} from './venue-smart';

/**
 * Venue Smart's camera set-up helpers, one set for the Venue Studio app, the
 * Duncit app and the web: what a camera's set-up QR says, several of a
 * recorder's channels added in one go, and a table zone's waiting times.
 */

/** What a camera's QR holds, as the add form's text fields; '' where it does not say. */
export interface CameraQrAddress {
  host: string;
  port: string;
  path: string;
  channel: string;
  /** Only ever for the sign-in fields on this phone: it must not reach a GraphQL variable or a log. */
  signIn: { username: string; password: string } | null;
}

/** A web page's address names the camera but not its stream, so only its host is used. */
const WEB_SCHEMES = new Set(['http', 'https']);
const USER_KEYS = new Set(['user', 'username', 'login']);
const PASSWORD_KEYS = new Set(['pass', 'password', 'pwd']);

/** Text before and after the first `mark`; all of it before when there is none. */
function cut(text: string, mark: string): [string, string] {
  const at = text.indexOf(mark);
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + mark.length)];
}

/** A URL piece decoded, or as it stands when it is not well encoded (a raw % in a password). */
function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The value of the first query pair whose name is in `keys`, else ''. */
function queryValue(pairs: readonly string[], keys: ReadonlySet<string>): string {
  const found = pairs.map((pair) => cut(pair, '=')).find(([key]) => keys.has(key.toLowerCase()));
  return found ? decoded(found[1]) : '';
}

/** The stream path with every sign-in taken out; '' when it still holds one it cannot lose. */
function cleanPath(path: string, pairs: readonly string[]): string {
  const kept = pairs.filter((pair) => !isCameraCredentialPair(pair)).join('&');
  const whole = kept ? `${path}?${kept}` : path;
  return whole !== '/' && isCleanCameraPath(whole) ? whole : '';
}

/** The channel an address names: in its query, or in a known maker's path. */
function channelOf(pairs: readonly string[], path: string): string {
  const typed = queryValue(pairs, new Set(['channel', 'ch']));
  if (isNumberBetween(typed, 1, 256)) return typed;
  const known = readVenueStreamPath(path);
  return known && venueStreamBrands(true).includes(known.brand) ? String(known.channel) : '';
}

/** One word of a QR read as a camera's address on the venue's network; null when it is not one. */
function readAddress(word: string): CameraQrAddress | null {
  const hasScheme = word.includes('://');
  const [scheme, rest] = hasScheme ? cut(word, '://') : ['', word];
  const web = WEB_SCHEMES.has(scheme.toLowerCase());
  if (hasScheme && !web && scheme.toLowerCase() !== 'rtsp') return null;
  const [beforeQuery, query] = cut(rest, '?');
  const [authority, tail] = cut(beforeQuery, '/');
  // The last @: a password may hold one itself.
  const at = authority.lastIndexOf('@');
  const [host, port] = cut(authority.slice(at + 1), ':');
  // A word on its own ("ABCD1234") is a maker's code, not a name on the network.
  if (!isLanCameraHost(host) || (!hasScheme && !host.includes('.'))) return null;
  const pairs = query.split('&').filter(Boolean);
  const path = web ? '' : cleanPath(`/${tail}`, pairs);
  const [user, pass] = cut(authority.slice(0, Math.max(at, 0)), ':');
  const username = decoded(user) || queryValue(pairs, USER_KEYS);
  const password = decoded(pass) || queryValue(pairs, PASSWORD_KEYS);
  return {
    host,
    port: !web && isNumberBetween(port, 1, 65535) ? port : '',
    path,
    channel: channelOf(pairs, path),
    signIn: username ? { username, password } : null,
  };
}

/**
 * Reads a camera's set-up QR: an rtsp:// address, or a host or IP on the
 * venue's network (with a port and a path, when it has them). A username and
 * password come back apart, for the sign-in fields on this phone only. Null
 * when the QR names no camera on the network — many only carry the maker's own
 * app code.
 */
export function readCameraQr(text: string): CameraQrAddress | null {
  const words = ['\r', '\n', '\t'].reduce((all, mark) => all.split(mark).join(' '), text).split(' ');
  for (const word of words) {
    const address = readAddress(word);
    if (address) return address;
  }
  return null;
}

/** "Hall 3": the typed name and the channel, the name cut so the whole fits the server's limit. */
function channelName(name: string, channel: number): string {
  const end = ` ${channel}`;
  return `${name.trim().slice(0, VENUE_CAMERA_TEXT_MAX - end.length).trim()}${end}`;
}

/**
 * What an add form saves: `single` for one camera, or `channels` (and no
 * `single`) when several of a recorder's channels were typed. Each channel
 * gets its own name and its own stream path (the schema asked for a path that
 * names the channel). Cameras on one typed door are counted once, by the
 * first of them.
 */
export function toVenueCameraInputs<K extends VenueCameraKind, P extends VenueSmartCameraPurpose>(
  values: AddVenueCameraValues<K, P>,
  venueId: string,
  defaults: Readonly<{ phone: K; entry: P }>,
) {
  const channels = values.kind === 'NVR_CHANNEL' ? venueCameraChannels(values.channel) : [];
  if (channels.length < 2) {
    return { single: toVenueCameraInput({ ...values, channel: channels.join('') }, venueId, defaults), channels: [] };
  }
  const sameDoor = values.door.trim() !== '';
  const plans = channels.map((channel, index) => {
    const path = venueStreamPathForChannel(values.path, channel) ?? values.path;
    const input = toVenueCameraInput({ ...values, name: channelName(values.name, channel), channel: String(channel), path }, venueId, defaults);
    return { channel, input: { ...input, is_primary: input.is_primary && (!sameDoor || index === 0) } };
  });
  return { single: null, channels: plans };
}

/** How long a table must look taken, or empty, before it changes — the server's own limits and what a new zone gets. */
export const VENUE_ZONE_WAITS = {
  occupied_after_sec: { min: 5, max: 600, usual: 30 },
  vacant_after_sec: { min: 10, max: 1800, usual: 120 },
} as const;

/** A zone's two waiting times, in seconds. */
export interface VenueZoneWaits {
  occupied_after_sec: number;
  vacant_after_sec: number;
}

/** The waiting times as typed. */
export type VenueZoneWaitsValues = Record<keyof VenueZoneWaits, string>;

/** A zone's waiting times: whole seconds, within the server's limits. */
export function makeVenueZoneWaitsSchema(t: Translate) {
  const seconds = ({ min, max }: Readonly<{ min: number; max: number }>) =>
    z
      .string()
      .trim()
      .refine((value) => isNumberBetween(value, min, max), { error: t('venueSmartCameras.cameras.zones.waitRange', { vars: { min, max } }) });
  return z.object({
    occupied_after_sec: seconds(VENUE_ZONE_WAITS.occupied_after_sec),
    vacant_after_sec: seconds(VENUE_ZONE_WAITS.vacant_after_sec),
  });
}

/** The fields for a zone: its own waiting times, or the usual ones for a new box. */
export const venueZoneWaitsDefaults = (zone: Partial<VenueZoneWaits>): VenueZoneWaitsValues => ({
  occupied_after_sec: String(zone.occupied_after_sec ?? VENUE_ZONE_WAITS.occupied_after_sec.usual),
  vacant_after_sec: String(zone.vacant_after_sec ?? VENUE_ZONE_WAITS.vacant_after_sec.usual),
});

export const toVenueZoneWaits = (values: VenueZoneWaitsValues): VenueZoneWaits => ({
  occupied_after_sec: Number(values.occupied_after_sec),
  vacant_after_sec: Number(values.vacant_after_sec),
});
