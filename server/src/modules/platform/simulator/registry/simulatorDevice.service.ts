import { z } from 'zod';
import { isDuplicateKeyError } from '@utils/mongo-error';
import { runTableQuery, type TableEntityConfig, type TableQueryInput } from '@utils/table-query';
import { validate } from '@utils/validate';
import type { SimulatorActor } from '../access/simulatorAccess.service';
import { NETWORK_PROFILES, SIMULATOR_BROWSERS } from '../simulator.constants';
import { conflict, idOrNotFound, notFound } from '../simulator.errors';
import { DEVICE_CATEGORIES, DEVICE_FRAMES, SimulatorDeviceModel, type ISimulatorDevice } from './simulatorDevice.model';

/** Allowlists for the shared table engine (simulatorDevicesTable). */
export const DEVICE_TABLE: TableEntityConfig = {
  searchFields: ['name', 'key', 'vendor'],
  sortFields: { name: 'name', vendor: 'vendor', category: 'category', width: 'width', height: 'height', scale: 'scale', browser: 'browser', archived: 'archived', updated_at: 'updated_at' },
  filterFields: {
    name: { type: 'string' },
    vendor: { type: 'string' },
    category: { type: 'enum' },
    browser: { type: 'enum' },
    touch: { type: 'boolean' },
    archived: { type: 'boolean' },
    width: { type: 'number' },
    updated_at: { type: 'date' },
  },
  defaultSort: { archived: 1, category: 1, name: 1 },
};

/** The longest side of a capture: the worker's own ceiling (4K). */
const MAX_CAPTURE = 3840;

export function captureOf(device: Pick<ISimulatorDevice, 'width' | 'height' | 'scale' | 'browser'>): { width: number; height: number } {
  // Only Chromium paints at the device's own pixel ratio for a capture; the others are captured at CSS pixels.
  const scale = device.browser === 'CHROMIUM' ? device.scale : 1;
  const ratio = Math.min(scale, MAX_CAPTURE / Math.max(device.width, device.height));
  const even = (value: number) => Math.max(2, Math.floor((value * ratio) / 2) * 2);
  return { width: even(device.width), height: even(device.height) };
}

export function toDevicePub(doc: ISimulatorDevice) {
  const capture = captureOf(doc);
  return {
    id: String(doc._id),
    key: doc.key,
    name: doc.name,
    vendor: doc.vendor,
    category: doc.category,
    width: doc.width,
    height: doc.height,
    scale: doc.scale,
    capture_width: capture.width,
    capture_height: capture.height,
    browser: doc.browser,
    user_agent: doc.user_agent,
    touch: doc.touch,
    mobile: doc.mobile,
    locale: doc.locale,
    timezone: doc.timezone,
    network_profile: doc.network_profile,
    frame: doc.frame,
    safe_area_top: doc.safe_area_top,
    safe_area_bottom: doc.safe_area_bottom,
    is_system: doc.is_system,
    archived: doc.archived,
    updated_at: doc.updated_at.toISOString(),
  };
}

const isTimezone = (zone: string): boolean => {
  try {
    return Boolean(new Intl.DateTimeFormat('en', { timeZone: zone }));
  } catch {
    return false;
  }
};

const isLocale = (locale: string): boolean => {
  try {
    return Intl.getCanonicalLocales(locale).length === 1;
  } catch {
    return false;
  }
};

const deviceInput = z.object({
  key: z.string().trim().toLowerCase().regex(/^[a-z0-9-]{2,40}$/, 'Use lowercase letters, numbers and hyphens'),
  name: z.string().trim().min(2).max(80),
  vendor: z.string().trim().max(40).default(''),
  category: z.enum(DEVICE_CATEGORIES),
  width: z.number().int().min(240).max(3840),
  height: z.number().int().min(240).max(3840),
  scale: z.number().min(1).max(4),
  browser: z.enum(SIMULATOR_BROWSERS),
  user_agent: z.string().trim().max(400).default(''),
  touch: z.boolean(),
  mobile: z.boolean(),
  locale: z.string().trim().refine(isLocale, 'Use a language code such as en-IN'),
  timezone: z.string().trim().refine(isTimezone, 'Use a time zone such as Asia/Kolkata'),
  network_profile: z.enum(NETWORK_PROFILES),
  frame: z.enum(DEVICE_FRAMES),
  safe_area_top: z.number().int().min(0).max(200).default(0),
  safe_area_bottom: z.number().int().min(0).max(200).default(0),
});

async function load(id: string): Promise<ISimulatorDevice> {
  const doc = await SimulatorDeviceModel.findById(idOrNotFound(id, 'device'));
  if (!doc) throw notFound('device');
  return doc;
}

const MAX_KEY = 40;
const MAX_NAME = 80;
/** What every copy of one device begins with, however many there are. */
const KEY_STEM = 24;

/** A key the device form takes: the source's, cut to leave room for its number. */
function copyKey(key: string, number: number): string {
  const suffix = `-copy-${number}`;
  return `${key.slice(0, MAX_KEY - suffix.length)}${suffix}`;
}

const duplicateKey = () => conflict('A device with that key already exists.');

export const simulatorDeviceService = {
  load,

  async table(query?: TableQueryInput | null) {
    const { docs, total, page, page_size } = await runTableQuery<ISimulatorDevice>(SimulatorDeviceModel, {}, query, DEVICE_TABLE);
    return { rows: docs.map(toDevicePub), total, page, page_size };
  },

  async list() {
    const docs = await SimulatorDeviceModel.find({ archived: false }).sort({ category: 1, vendor: 1, name: 1 });
    return docs.map(toDevicePub);
  },

  get: async (id: string) => toDevicePub(await load(id)),

  async create(raw: unknown, actor: SimulatorActor) {
    const input = await validate(deviceInput, raw);
    try {
      return toDevicePub(await SimulatorDeviceModel.create({ ...input, updated_by_id: actor.id }));
    } catch (error) {
      if (isDuplicateKeyError(error)) throw duplicateKey();
      throw error;
    }
  },

  async update(id: string, raw: unknown, actor: SimulatorActor) {
    const input = await validate(deviceInput, raw);
    const doc = await load(id);
    try {
      doc.set({ ...input, updated_by_id: actor.id });
      return toDevicePub(await doc.save());
    } catch (error) {
      if (isDuplicateKeyError(error)) throw duplicateKey();
      throw error;
    }
  },

  /** A copy to change, under the first free name. */
  async duplicate(id: string, actor: SimulatorActor) {
    const source = await load(id);
    const rows = await SimulatorDeviceModel.find({ key: { $regex: `^${source.key.slice(0, KEY_STEM)}` } }).select('key').lean();
    const taken = new Set(rows.map((row) => row.key));
    let number = 1;
    while (taken.has(copyKey(source.key, number))) number += 1;
    const label = ` (${number})`;
    const { vendor, category, width, height, scale, browser, user_agent, touch, mobile, locale, timezone, network_profile, frame, safe_area_top, safe_area_bottom } = source;
    const copy = await SimulatorDeviceModel.create({
      vendor,
      category,
      width,
      height,
      scale,
      browser,
      user_agent,
      touch,
      mobile,
      locale,
      timezone,
      network_profile,
      frame,
      safe_area_top,
      safe_area_bottom,
      key: copyKey(source.key, number),
      name: `${source.name.slice(0, MAX_NAME - label.length)}${label}`,
      is_system: false,
      archived: false,
      updated_by_id: actor.id,
    });
    return toDevicePub(copy);
  },

  async setArchived(id: string, archived: boolean, actor: SimulatorActor) {
    const doc = await load(id);
    doc.archived = archived;
    doc.updated_by_id = actor.id;
    await doc.save();
    return toDevicePub(doc);
  },
};
