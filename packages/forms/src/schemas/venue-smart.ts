import { z } from 'zod';
import { isDbHost, isVenueTableLabel, toDigits } from '@duncit/regex';
import {
  isVenueNetworkCameraKind,
  renamedVenueCameraInput,
  VENUE_CHANNEL_MAX,
  venueStreamPathForChannel,
  type RenamableVenueCamera,
  type VenueAddCameraKind,
  type VenueCameraKind,
  type VenueSmartCameraPurpose,
  type VenueTableAutomationKey,
} from '@duncit/utils';

import type { Translate } from './translate';

/**
 * Venue Smart's form rules — a table, a paired device's name, a camera's name
 * and the add-a-camera form with a network camera's address — one set for the
 * Venue Studio app and the Partners portal, the same limits the server checks
 * (venueTable.validator.ts, venueDevice, venueCamera.validate.ts). There is no
 * username or password anywhere: a network camera's are typed on the phone
 * that runs it and never leave it.
 */

/** The server validator's limits (saveVenueTable): the form says no before the server has to. */
export const VENUE_TABLE_LIMITS = { labelMax: 12, textMax: 40, seatsMin: 1, seatsMax: 50 } as const;

/** What the add/edit table form holds; seats stay text while typed. */
export interface VenueTableFormValues {
  label: string;
  seats: string;
  area: string;
  floor: string;
}

/** The table being edited, or nothing for a new one. */
export interface EditableVenueTable {
  id: string;
  label: string;
  seats: number;
  area: string;
  floor: string;
}

const seatsInRange = (value: string) => {
  const seats = Number(value);
  return Number.isInteger(seats) && seats >= VENUE_TABLE_LIMITS.seatsMin && seats <= VENUE_TABLE_LIMITS.seatsMax;
};

/** The same rules as the server's saveVenueTable, worded from the copy bundle. */
export function makeVenueTableSchema(t: Translate) {
  const tooLong = (max: number) => t('venueSmartFloor.form.errors.tooLong', { vars: { max } });
  const text = z.string().trim().max(VENUE_TABLE_LIMITS.textMax, { error: tooLong(VENUE_TABLE_LIMITS.textMax) });
  return z.object({
    label: z
      .string()
      .trim()
      .min(1, { error: t('venueSmartFloor.form.errors.nameRequired') })
      .max(VENUE_TABLE_LIMITS.labelMax, { error: tooLong(VENUE_TABLE_LIMITS.labelMax) })
      .refine((value) => value === '' || isVenueTableLabel(value), { error: t('venueSmartFloor.form.errors.nameChars') }),
    seats: z
      .string()
      .trim()
      .min(1, { error: t('venueSmartFloor.form.errors.seatsRequired') })
      .refine((value) => value === '' || seatsInRange(value), {
        error: t('venueSmartFloor.form.errors.seatsRange', {
          vars: { min: VENUE_TABLE_LIMITS.seatsMin, max: VENUE_TABLE_LIMITS.seatsMax },
        }),
      }),
    area: text,
    floor: text,
  });
}

/** The form's starting values: the table's own, or a blank table. */
export function venueTableFormDefaults(table: EditableVenueTable | null): VenueTableFormValues {
  if (!table) return { label: '', seats: '', area: '', floor: '' };
  return { label: table.label, seats: String(table.seats), area: table.area, floor: table.floor };
}

/** What saveVenueTable takes: an id only when editing, trimmed text, seats as a number. */
export function toSaveVenueTableInput(venueId: string, tableId: string | null, values: VenueTableFormValues) {
  return {
    ...(tableId ? { id: tableId } : {}),
    venue_id: venueId,
    label: values.label.trim(),
    seats: Number(values.seats),
    area: values.area.trim(),
    floor: values.floor.trim(),
  };
}

/**
 * saveVenueTable for one automation switch: the table as it is saved (its
 * place in the order too) and only that
 * switch, so two people changing two switches never undo each other.
 */
export function toVenueTableAutomationInput(
  table: Readonly<EditableVenueTable & { venue_id: string; sort: number }>,
  key: VenueTableAutomationKey,
  on: boolean,
) {
  const { id, venue_id, label, seats, area, floor, sort } = table;
  return { id, venue_id, label, seats, area, floor, sort, automations: { [key]: on } };
}

/** The server's limit on a device's name. */
export const VENUE_DEVICE_NAME_MAX = 60;

/** A device's name: what the owner calls it on the list ("Counter tablet"), 1 to 60 characters. */
export const makeVenueDeviceNameSchema = (t: Translate) =>
  z.object({
    name: z
      .string()
      .trim()
      .min(1, { error: t('venueSmartCameras.devices.form.nameRequired') })
      .max(VENUE_DEVICE_NAME_MAX, { error: t('venueSmartCameras.devices.form.nameTooLong') }),
  });

export type VenueDeviceNameValues = z.input<ReturnType<typeof makeVenueDeviceNameSchema>>;

/** The server's limit on a camera's name and its door (area). */
export const VENUE_CAMERA_TEXT_MAX = 60;

const cameraText = (t: Translate, required: boolean) =>
  z
    .string()
    .trim()
    .min(required ? 1 : 0, { error: t('venueSmartCameras.cameras.form.nameRequired') })
    .max(VENUE_CAMERA_TEXT_MAX, { error: t('venueSmartCameras.cameras.form.tooLong') });

/** A camera's name on its own: what a rename checks. */
export const makeVenueCameraNameSchema = (t: Translate) => z.object({ name: cameraText(t, true) });

export type VenueCameraNameValues = z.input<ReturnType<typeof makeVenueCameraNameSchema>>;

const LAN_SUFFIXES = new Set(['local', 'lan', 'home', 'internal', 'arpa']);
const CREDENTIAL_KEYS = new Set(['user', 'username', 'pass', 'password', 'pwd', 'login', 'auth', 'token', 'key']);

const isWholeNumber = (text: string): boolean => text !== '' && toDigits(text) === text;

/** A whole number from `min` to `max`, typed as digits. */
export const isNumberBetween = (text: string, min: number, max: number): boolean =>
  isWholeNumber(text) && Number(text) >= min && Number(text) <= max;

/** 10.x, 172.16–31.x or 192.168.x. */
function isPrivateIpv4(host: string): boolean {
  if (host.startsWith('10.') || host.startsWith('192.168.')) return true;
  return host.startsWith('172.') && isNumberBetween(host.split('.').slice(1, 2).join(''), 16, 31);
}

/** A private IPv4 address, or a host name that only resolves inside a LAN (one word, or .local and the like). */
export function isLanCameraHost(host: string): boolean {
  if (!isDbHost(host)) return false;
  const labels = host.split('.');
  if (labels.length === 4 && labels.every(isWholeNumber)) {
    return labels.every((label) => Number(label) <= 255) && isPrivateIpv4(host);
  }
  return labels.length === 1 || LAN_SUFFIXES.has(labels.slice(-1).join('').toLowerCase());
}

/** What parts a path: some cameras write the sign-in into the path itself (/user=admin_password=…). */
const PATH_BREAKS = ['?', '&', ';', '_'];

/** True for `user=…`, `password=…` and the like: a piece of a stream path that signs in. */
export const isCameraCredentialPair = (pair: string): boolean =>
  pair.includes('=') && CREDENTIAL_KEYS.has(pair.split('=').slice(0, 1).join('').toLowerCase());

/** A stream path that starts with / and signs nothing in: no @, no scheme, no spaces, no user or password anywhere in it. */
export function isCleanCameraPath(path: string): boolean {
  if (!path.startsWith('/') || path.includes('@') || path.includes('://') || path.includes(' ')) return false;
  const pieces = PATH_BREAKS.reduce((text, mark) => text.split(mark).join('/'), path).split('/');
  return !pieces.some(isCameraCredentialPair);
}

/** How many of a recorder's channels are added in one go. */
export const VENUE_CHANNELS_AT_ONCE = 32;

/** One typed part of a channel list, "3" or "1-4", as its first and last channel; null when it is neither. */
function channelRange(part: string): [number, number] | null {
  const ends = part.split('-').map((end) => end.trim());
  if (ends.length > 2 || !ends.every((end) => isNumberBetween(end, 1, VENUE_CHANNEL_MAX))) return null;
  const numbers = ends.map(Number);
  const [first, last] = [Math.min(...numbers), Math.max(...numbers)];
  return [first, last];
}

/** The recorder channels typed as "3", "1-4" or "1-4, 7", in order and each once; none when any part is not a channel. */
export function venueCameraChannels(text: string): number[] {
  const channels = new Set<number>();
  for (const part of text.split(',')) {
    const range = channelRange(part);
    if (!range) return [];
    for (let channel = range[0]; channel <= range[1]; channel += 1) channels.add(channel);
  }
  return [...channels].sort((a, b) => a - b);
}

/**
 * What is wrong with the typed channels, as a copy key, or null. Several at
 * once need a stream path that says which channel it is (a known maker's):
 * every channel sharing one path would count the same picture over and over.
 */
function channelsIssue(values: Readonly<{ channel: string; path: string }>): string | null {
  const channels = venueCameraChannels(values.channel);
  if (channels.length === 0) return 'venueSmartCameras.cameras.form.channelInvalid';
  if (channels.length > VENUE_CHANNELS_AT_ONCE) return 'venueSmartCameras.cameras.form.channelsTooMany';
  if (channels.length > 1 && venueStreamPathForChannel(values.path, 1) === null) return 'venueSmartCameras.cameras.form.channelsNeedBrand';
  return null;
}

/**
 * The add-a-camera flow as one form. Kind and purpose are picked on steps one
 * and two; the rest is step three. `K` and `P` are the surface's own kind and
 * purpose types (its codegen enums, or the plain unions).
 */
export interface AddVenueCameraValues<K extends VenueCameraKind = VenueCameraKind, P extends VenueSmartCameraPurpose = VenueSmartCameraPurpose> {
  kind: VenueAddCameraKind<K> | null;
  purpose: P | null;
  name: string;
  /** Which door an entry camera watches; cameras on the same door count once. */
  door: string;
  /** The phone that films (a phone camera) or the device that runs a network camera. */
  device_id: string;
  host: string;
  port: string;
  path: string;
  /** A recorder's channel; several at once ("1-4, 7") while adding, see venueCameraChannels. */
  channel: string;
}

/** A blank add-a-camera form: nothing picked, nothing typed. */
export function addVenueCameraDefaults<
  K extends VenueCameraKind = VenueCameraKind,
  P extends VenueSmartCameraPurpose = VenueSmartCameraPurpose,
>(): AddVenueCameraValues<K, P> {
  return { kind: null, purpose: null, name: '', door: '', device_id: '', host: '', port: '', path: '', channel: '' };
}

/**
 * Step three's rules; a network camera's address is checked like the server does.
 * `part` 'address' checks the address alone (a saved camera's name and device stay as they are).
 */
export function makeAddVenueCameraSchema<K extends VenueCameraKind = VenueCameraKind, P extends VenueSmartCameraPurpose = VenueSmartCameraPurpose>(
  t: Translate,
  part: 'all' | 'address' = 'all',
) {
  const all = part === 'all';
  return z
    .object({
      kind: z.custom<VenueAddCameraKind<K> | null>(),
      purpose: z.custom<P | null>(),
      name: all ? cameraText(t, true) : z.string(),
      door: all ? cameraText(t, false) : z.string(),
      device_id: all ? z.string().min(1, { error: t('venueSmartCameras.cameras.form.deviceRequired') }) : z.string(),
      host: z.string().trim(),
      port: z.string().trim(),
      path: z.string().trim(),
      channel: z.string().trim(),
    })
    .superRefine((values, ctx) => {
      if (!isVenueNetworkCameraKind(values.kind)) return;
      const issue = (path: keyof AddVenueCameraValues, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
      if (!isLanCameraHost(values.host)) issue('host', t('venueSmartCameras.cameras.form.hostInvalid'));
      if (values.port && !isNumberBetween(values.port, 1, 65535)) issue('port', t('venueSmartCameras.cameras.form.portInvalid'));
      if (values.path && !isCleanCameraPath(values.path)) issue('path', t('venueSmartCameras.cameras.form.pathInvalid'));
      if (values.kind !== 'NVR_CHANNEL') return;
      if (!all && !isNumberBetween(values.channel, 1, VENUE_CHANNEL_MAX)) issue('channel', t('venueSmartCameras.cameras.form.channelInvalid'));
      const several = all ? channelsIssue(values) : null;
      if (several) issue('channel', t(several, { vars: { max: VENUE_CHANNELS_AT_ONCE } }));
    });
}

/** Changing a saved network camera's address: the add form's own address rules, nothing else. */
export const makeVenueCameraAddressSchema = <K extends VenueCameraKind = VenueCameraKind, P extends VenueSmartCameraPurpose = VenueSmartCameraPurpose>(
  t: Translate,
) => makeAddVenueCameraSchema<K, P>(t, 'address');

const numberText = (value: number | null | undefined): string => (value ? String(value) : '');

/** A saved camera's address as the add form's text fields, to change it. */
export function venueCameraAddressDefaults<K extends VenueCameraKind, P extends VenueSmartCameraPurpose>(
  camera: Readonly<{ kind: K; purpose: P; network?: { host: string; port?: number | null; path?: string | null; channel?: number | null } | null }>,
): AddVenueCameraValues<K, P> {
  const network = camera.network;
  return {
    ...addVenueCameraDefaults<K, P>(),
    kind: camera.kind,
    purpose: camera.purpose,
    host: network?.host ?? '',
    port: numberText(network?.port),
    path: network?.path ?? '',
    channel: numberText(network?.channel),
  };
}

/**
 * A saved network camera sent back unchanged but for where it is: host, port,
 * path and channel. Its name, door, device, line, zones and counts stay; never
 * a username or a password.
 */
export function readdressedVenueCameraInput<K extends string, P extends string, Codec extends string>(
  camera: RenamableVenueCamera<K, P, Codec> & Readonly<{ name: string }>,
  values: Pick<AddVenueCameraValues, 'host' | 'port' | 'path' | 'channel'>,
) {
  const input = renamedVenueCameraInput(camera, camera.name);
  return {
    ...input,
    network: {
      ...input.network,
      host: values.host.trim(),
      port: values.port ? Number(values.port) : null,
      path: values.path.trim() || null,
      channel: camera.kind === 'NVR_CHANNEL' ? Number(values.channel) : null,
    },
  };
}

/**
 * What saveVenueCameraSource is sent: never a username or a password, and only
 * what the kind needs. `values` comes with the surface's own PHONE and ENTRY
 * values, so the input keeps its types (an unpicked kind and purpose read as a
 * door phone).
 */
export function toVenueCameraInput<K extends VenueCameraKind, P extends VenueSmartCameraPurpose>(
  values: AddVenueCameraValues<K, P>,
  venueId: string,
  defaults: Readonly<{ phone: K; entry: P }>,
) {
  const kind = values.kind === 'THIS_PHONE' || values.kind === null ? defaults.phone : values.kind;
  const purpose = values.purpose ?? defaults.entry;
  const entry = purpose === 'ENTRY';
  const name = values.name.trim();
  const base = {
    venue_id: venueId,
    name,
    // A door camera is its door's main camera, so footfall counts it — and only it.
    area: entry ? values.door.trim() || name : '',
    is_primary: entry,
    kind,
    purpose,
  };
  if (!isVenueNetworkCameraKind(kind)) return { ...base, capture_device_id: values.device_id };
  return {
    ...base,
    processor_device_id: values.device_id,
    network: {
      host: values.host.trim(),
      port: values.port ? Number(values.port) : null,
      path: values.path.trim() || null,
      channel: kind === 'NVR_CHANNEL' ? Number(values.channel) : null,
    },
  };
}
