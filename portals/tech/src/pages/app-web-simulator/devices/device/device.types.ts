import { z } from 'zod';
import type { SimulatorDeviceInput } from '@duncit/gql-types';
import { isUrlSlug } from '@duncit/regex';
import { text, whole, type RuleMessages } from '../../settings/forms/rules';
import type { DeviceRow } from '../queries';

const CATEGORIES = ['PHONE', 'TABLET', 'FOLDABLE', 'DESKTOP', 'CUSTOM'] as const;
const FRAMES = ['NONE', 'PHONE_ISLAND', 'PHONE_NOTCH', 'PHONE_PUNCH', 'PHONE_CLASSIC', 'FOLDABLE', 'TABLET', 'LAPTOP', 'MONITOR'] as const;
const BROWSERS = ['CHROMIUM', 'FIREFOX', 'WEBKIT'] as const;
const NETWORKS = ['NONE', 'FAST_4G', 'SLOW_4G', 'SLOW_3G', 'OFFLINE'] as const;

/** The smallest and largest viewport, in CSS pixels. */
export const SIDE = { min: 240, max: 3840 } as const;
export const SCALE = { min: 1, max: 4 } as const;
export const SAFE_AREA_MAX = 200;

/** True when the browser itself knows the value: no list of languages or zones to fall behind. */
function accepted(check: () => unknown): boolean {
  try {
    check();
    return true;
  } catch {
    return false;
  }
}

const isLocale = (value: string): boolean => value !== '' && accepted(() => Intl.getCanonicalLocales(value));
const isTimeZone = (value: string): boolean => value !== '' && accepted(() => new Intl.DateTimeFormat('en', { timeZone: value }));

export interface DeviceMessages extends RuleMessages {
  key: string;
  locale: string;
  timezone: string;
  scale: string;
}

export const deviceSchema = (m: DeviceMessages) =>
  z.object({
    key: text(m, 2, 40).toLowerCase().refine(isUrlSlug, m.key),
    name: text(m, 2, 80),
    vendor: text(m, 0, 40),
    category: z.enum(CATEGORIES),
    width: whole(m, SIDE.min, SIDE.max),
    height: whole(m, SIDE.min, SIDE.max),
    scale: z.coerce.number({ error: m.scale }).min(SCALE.min, m.scale).max(SCALE.max, m.scale),
    browser: z.enum(BROWSERS),
    user_agent: text(m, 0, 400),
    touch: z.boolean(),
    mobile: z.boolean(),
    locale: z.string().trim().refine(isLocale, m.locale),
    timezone: z.string().trim().refine(isTimeZone, m.timezone),
    network_profile: z.enum(NETWORKS),
    frame: z.enum(FRAMES),
    safe_area_top: whole(m, 0, SAFE_AREA_MAX),
    safe_area_bottom: whole(m, 0, SAFE_AREA_MAX),
  });

export type DeviceForm = z.infer<ReturnType<typeof deviceSchema>>;

export const BLANK_DEVICE: DeviceForm = {
  key: '',
  name: '',
  vendor: '',
  category: 'PHONE',
  width: 390,
  height: 844,
  scale: 3,
  browser: 'CHROMIUM',
  user_agent: '',
  touch: true,
  mobile: true,
  locale: 'en-IN',
  timezone: 'Asia/Kolkata',
  network_profile: 'NONE',
  frame: 'PHONE_ISLAND',
  safe_area_top: 0,
  safe_area_bottom: 0,
};

const oneOf = <T extends string>(values: readonly T[], value: string, fallback: T): T => values.find((entry) => entry === value) ?? fallback;

/** A stored device, as the form edits it. */
export const toDeviceForm = (row: DeviceRow): DeviceForm => ({
  key: row.key,
  name: row.name,
  vendor: row.vendor,
  category: oneOf(CATEGORIES, row.category, 'CUSTOM'),
  width: row.width,
  height: row.height,
  scale: row.scale,
  browser: row.browser,
  user_agent: row.user_agent,
  touch: row.touch,
  mobile: row.mobile,
  locale: row.locale,
  timezone: row.timezone,
  network_profile: row.network_profile,
  frame: oneOf(FRAMES, row.frame, 'NONE'),
  safe_area_top: row.safe_area_top,
  safe_area_bottom: row.safe_area_bottom,
});

export const toDeviceInput = (form: DeviceForm): SimulatorDeviceInput => ({ ...form });
