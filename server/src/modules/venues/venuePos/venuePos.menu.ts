import { GraphQLError } from 'graphql';
import { Schema } from 'mongoose';
import { VENUE_FOOD_PRICE_MAX } from '@modules/venues/venue/venue.constants';
import { BARCODE } from '@utils/regex';
import { POS_STATIONS, type PosStation } from './venuePos.constants';

/**
 * What the POS adds to a dish on the venue's existing food menu: the station
 * its ticket goes to, its sizes, its modifier groups, a quick "sold out" and
 * the barcode a register scans to add it.
 *
 * Backward compatible by construction: every field is optional on the stored
 * dish and on the input, and a save that does not name one KEEPS what the dish
 * already has — an older app or console re-saving the menu never wipes a
 * venue's sizes or modifiers. Prices are rupees, like the dish's own price.
 */

export const POS_MENU_LIMITS = { sizes: 6, groups: 6, options: 12, name: 40, ml: 5000 } as const;
export const POS_MODIFIER_CHOICES = ['ONE', 'MANY'] as const;
export type PosModifierChoice = (typeof POS_MODIFIER_CHOICES)[number];

export interface IVenueFoodSize {
  name: string;
  ml: number | null;
  /** Rupees for one of this size — replaces the dish's price. */
  price: number;
}

export interface IVenueFoodModifierOption {
  name: string;
  /** Rupees added per item; 0 for a free choice. */
  price: number;
}

export interface IVenueFoodModifierGroup {
  name: string;
  required: boolean;
  choose: PosModifierChoice;
  options: IVenueFoodModifierOption[];
}

/** The POS fields as a dish stores them. Absent on a dish saved before the POS existed. */
export interface VenueFoodPosFields {
  station?: PosStation;
  sizes?: IVenueFoodSize[];
  modifier_groups?: IVenueFoodModifierGroup[];
  sold_out?: boolean;
  /** What a scanner reads off the pack; '' when the dish has none. */
  barcode?: string;
}

/** The stored shape: spread into the venue model's dish schema. Every field defaults, so an old dish reads clean. */
export const venueFoodPosSchemaFields = {
  station: { type: String, enum: POS_STATIONS, default: 'KITCHEN' },
  sizes: {
    type: [new Schema<IVenueFoodSize>({ name: { type: String, required: true, trim: true, maxlength: POS_MENU_LIMITS.name }, ml: { type: Number, default: null, min: 1, max: POS_MENU_LIMITS.ml }, price: { type: Number, required: true, min: 1, max: VENUE_FOOD_PRICE_MAX } }, { _id: false })],
    default: [],
  },
  modifier_groups: {
    type: [
      new Schema<IVenueFoodModifierGroup>(
        {
          name: { type: String, required: true, trim: true, maxlength: POS_MENU_LIMITS.name },
          required: { type: Boolean, default: false },
          choose: { type: String, enum: POS_MODIFIER_CHOICES, default: 'ONE' },
          options: {
            type: [new Schema<IVenueFoodModifierOption>({ name: { type: String, required: true, trim: true, maxlength: POS_MENU_LIMITS.name }, price: { type: Number, default: 0, min: 0, max: VENUE_FOOD_PRICE_MAX } }, { _id: false })],
            default: [],
          },
        },
        { _id: false }
      ),
    ],
    default: [],
  },
  sold_out: { type: Boolean, default: false },
  barcode: { type: String, default: '', trim: true, maxlength: 64 },
};

const bad = (message: string): never => {
  throw new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT' } });
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const list = (value: unknown, max: number, message: string): unknown[] => {
  const items = Array.isArray(value) ? value : [];
  if (items.length > max) bad(message);
  return items;
};

function name(raw: unknown, what: string, dish: string): string {
  const value = text(raw);
  if (!value || value.length > POS_MENU_LIMITS.name) bad(`Give every ${what} of "${dish}" a name of up to ${POS_MENU_LIMITS.name} characters`);
  return value;
}

/** Rupees with at most two decimals, from `min` to the menu's price cap. */
function rupees(raw: unknown, min: number, what: string, dish: string): number {
  const value = Math.round(Number(raw) * 100) / 100;
  if (!Number.isFinite(value) || value < min || value > VENUE_FOOD_PRICE_MAX) {
    bad(`Enter a price from ${min} to ${VENUE_FOOD_PRICE_MAX} for each ${what} of "${dish}"`);
  }
  return value;
}

function unique<T extends { name: string }>(items: T[], what: string, dish: string): T[] {
  const names = new Set(items.map((item) => item.name.toLowerCase()));
  if (names.size !== items.length) bad(`"${dish}" lists the same ${what} twice`);
  return items;
}

function size(raw: unknown, dish: string): IVenueFoodSize {
  const value = record(raw);
  const ml = value.ml === undefined || value.ml === null || value.ml === '' ? null : Number(value.ml);
  if (ml !== null && (!Number.isInteger(ml) || ml < 1 || ml > POS_MENU_LIMITS.ml)) bad(`Enter the ml of each size of "${dish}" as a whole number`);
  return { name: name(value.name, 'size', dish), ml, price: rupees(value.price, 1, 'size', dish) };
}

function group(raw: unknown, dish: string): IVenueFoodModifierGroup {
  const value = record(raw);
  const groupName = name(value.name, 'modifier group', dish);
  const options = list(value.options, POS_MENU_LIMITS.options, `A modifier group of "${dish}" can have at most ${POS_MENU_LIMITS.options} options`).map(
    (option) => ({ name: name(record(option).name, 'option', dish), price: rupees(record(option).price, 0, 'option', dish) })
  );
  if (options.length === 0) bad(`Add at least one option to "${groupName}" of "${dish}"`);
  const choose = value.choose === 'MANY' ? 'MANY' : 'ONE';
  if (value.choose !== undefined && value.choose !== null && !POS_MODIFIER_CHOICES.includes(value.choose as PosModifierChoice)) {
    bad(`Choose whether "${groupName}" takes one option or many`);
  }
  return { name: groupName, required: value.required === true, choose, options: unique(options, 'option', dish) };
}

function station(raw: unknown, current: PosStation | undefined): PosStation {
  if (raw === undefined || raw === null || raw === '') return current ?? 'KITCHEN';
  if (!POS_STATIONS.includes(raw as PosStation)) bad('Choose where the dish is made: BAR or KITCHEN');
  return raw as PosStation;
}

function barcode(raw: unknown, dish: string): string {
  const value = text(raw);
  if (value && !BARCODE.test(value)) bad(`Enter the barcode of "${dish}" as up to 64 letters, digits or symbols, with no spaces`);
  return value;
}

/** One barcode is one dish: a scan that could mean two would ring up the wrong one. */
export function assertUniqueBarcodes(menu: readonly { name: string; barcode?: string }[]): void {
  const owners = new Map<string, string>();
  for (const dish of menu) {
    const code = (dish.barcode ?? '').toLowerCase();
    const owner = owners.get(code);
    if (code && owner !== undefined) bad(`"${owner}" and "${dish.name}" have the same barcode`);
    if (code) owners.set(code, dish.name);
  }
}

/**
 * A dish's POS fields from a menu save. A field left out (or null) keeps what
 * the dish already has; a sent one is checked and replaces it.
 */
export function normalizePosMenuFields(raw: Record<string, unknown>, current: VenueFoodPosFields | undefined, dish: string): Required<VenueFoodPosFields> {
  const keep = (key: keyof VenueFoodPosFields) => raw[key] === undefined || raw[key] === null;
  const sizes = keep('sizes')
    ? (current?.sizes ?? [])
    : unique(list(raw.sizes, POS_MENU_LIMITS.sizes, `"${dish}" can have at most ${POS_MENU_LIMITS.sizes} sizes`).map((each) => size(each, dish)), 'size', dish);
  const groups = keep('modifier_groups')
    ? (current?.modifier_groups ?? [])
    : unique(
        list(raw.modifier_groups, POS_MENU_LIMITS.groups, `"${dish}" can have at most ${POS_MENU_LIMITS.groups} modifier groups`).map((each) => group(each, dish)),
        'modifier group',
        dish
      );
  return {
    station: station(raw.station, current?.station),
    sizes,
    modifier_groups: groups,
    sold_out: keep('sold_out') ? current?.sold_out === true : raw.sold_out === true,
    barcode: keep('barcode') ? (current?.barcode ?? '') : barcode(raw.barcode, dish),
  };
}

/** The POS fields as the GraphQL VenueFoodItem reads them; a dish from before the POS reads as kitchen, one price, no modifiers. */
export const toPosMenuFieldsPub = (dish: VenueFoodPosFields) => ({
  station: dish.station ?? 'KITCHEN',
  sizes: (dish.sizes ?? []).map((each) => ({ name: each.name, ml: each.ml ?? null, price: each.price })),
  modifier_groups: (dish.modifier_groups ?? []).map((each) => ({
    name: each.name,
    required: each.required === true,
    choose: each.choose ?? 'ONE',
    options: (each.options ?? []).map((option) => ({ name: option.name, price: option.price })),
  })),
  sold_out: dish.sold_out === true,
  barcode: dish.barcode || null,
});
