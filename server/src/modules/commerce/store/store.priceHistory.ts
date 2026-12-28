import { Schema } from 'mongoose';

/**
 * What a store product (or one of its variants) has really been sold at, and
 * the "lowest price in the 30 days before" any percentage off is counted from.
 *
 * A price is recorded only while the product is PUBLISHED: a figure typed into a
 * draft was never charged to anyone, so it can never become a "was" price. The
 * reference is worked out when the price changes and stored beside the log, so
 * the shelf's database query and a product card read the very same number.
 */

const DAY_MS = 86_400_000;
export const PRICE_LOOKBACK_MS = 30 * DAY_MS;
/** Entries kept per unit: years of ordinary price changes. */
const MAX_LOG = 400;

export interface IStorePriceEntry {
  price: number;
  from: Date;
  /** Null while it is still the selling price; a sale's entry carries its planned end. */
  to: Date | null;
  sale: boolean;
}

export interface IStorePriceTrail {
  log: IStorePriceEntry[];
  /** When the selling price began (or came back, after a sale). */
  since: Date | null;
  /** The lowest price in the 30 days before `since`; 0 when none is recorded. */
  ref: number;
  /** The same two for the sale price: running or still to come. */
  sale_since: Date | null;
  sale_ref: number;
}

const entrySchema = new Schema<IStorePriceEntry>(
  {
    price: { type: Number, required: true, min: 0 },
    from: { type: Date, required: true },
    to: { type: Date, default: null },
    sale: { type: Boolean, default: false },
  },
  { _id: false }
);

export const priceTrailSchema = new Schema<IStorePriceTrail>(
  {
    log: { type: [entrySchema], default: [] },
    since: { type: Date, default: null },
    ref: { type: Number, default: 0 },
    sale_since: { type: Date, default: null },
    sale_ref: { type: Number, default: 0 },
  },
  { _id: false }
);

export interface StoreSaleWindow {
  starts_at: Date | null;
  ends_at: Date | null;
}

/** One unit's prices: what a product or a variant carries. */
export interface StorePricedUnit {
  unit_cost: number;
  sale_price?: number | null;
  price_trail?: IStorePriceTrail | null;
}

/** The lowest price charged at any moment of the 30 days before `at`; 0 when nothing was recorded. */
export function lowestBefore(log: readonly IStorePriceEntry[], at: Date): number {
  const start = at.getTime() - PRICE_LOOKBACK_MS;
  const prices = log
    .filter((e) => e.from.getTime() < at.getTime() && (e.to === null || e.to.getTime() > start))
    .map((e) => e.price);
  return prices.length ? Math.min(...prices) : 0;
}

/** Close the running regular price, and open the new one, when it changed. */
function recordRegular(log: IStorePriceEntry[], price: number, selling: boolean, now: Date): IStorePriceEntry | null {
  const open = log.find((e) => !e.sale && e.to === null);
  if (open && selling && open.price === price) return open;
  if (open) open.to = now;
  if (!selling || price <= 0) return null;
  const entry: IStorePriceEntry = { price, from: now, to: null, sale: false };
  log.push(entry);
  return entry;
}

/** The sale entry in force or to come, extended when unchanged and closed when it is not. */
function recordSale(log: IStorePriceEntry[], price: number, window: StoreSaleWindow, now: Date): IStorePriceEntry | null {
  const wanted = price > 0 && window.ends_at !== null && window.ends_at.getTime() > now.getTime();
  const starts = new Date(Math.max(window.starts_at?.getTime() ?? 0, now.getTime()));
  const running = log.find((e) => e.sale && e.from.getTime() <= now.getTime() && e.to !== null && e.to.getTime() > now.getTime());
  if (running && wanted && running.price === price && starts.getTime() === now.getTime()) {
    running.to = window.ends_at;
    return running;
  }
  if (running) running.to = now;
  if (!wanted) return null;
  const entry: IStorePriceEntry = { price, from: starts, to: window.ends_at, sale: true };
  log.push(entry);
  return entry;
}

/** When the regular price last took over: its own start, or the end of the latest sale since. */
function regularSince(log: readonly IStorePriceEntry[], from: Date, now: Date): Date {
  const ended = log
    .filter((e) => e.sale && e.to !== null && e.to.getTime() <= now.getTime() && e.to.getTime() > from.getTime())
    .map((e) => (e.to as Date).getTime());
  return new Date(Math.max(from.getTime(), ...ended));
}

/**
 * The trail after a save. `before` is the unit as it stood (null for a new one);
 * `wasSelling` / `selling` say whether shoppers could buy it before and after.
 * Saving the same prices again changes nothing.
 */
export function nextPriceTrail(input: {
  before: StorePricedUnit | null;
  wasSelling: boolean;
  selling: boolean;
  unit_cost: number;
  sale_price: number;
  window: StoreSaleWindow;
  now: Date;
}): IStorePriceTrail {
  const { before, now, selling } = input;
  // A sale planned but not begun was never charged: it is dropped and re-planned.
  const log = (before?.price_trail?.log ?? [])
    .map((e) => ({ price: e.price, from: e.from, to: e.to ?? null, sale: e.sale }))
    .filter((e) => !e.sale || e.from.getTime() < now.getTime());
  // On sale before prices were recorded: its price is known from today, not from earlier.
  if (log.length === 0 && before && input.wasSelling && before.unit_cost > 0) {
    log.push({ price: before.unit_cost, from: now, to: null, sale: false });
  }
  const regular = recordRegular(log, input.unit_cost, selling, now);
  const sale = recordSale(log, selling ? input.sale_price : 0, input.window, now);
  const since = regular ? regularSince(log, regular.from, now) : null;
  return {
    log: log.slice(-MAX_LOG),
    since,
    ref: since ? lowestBefore(log, since) : 0,
    sale_since: sale?.from ?? null,
    sale_ref: sale ? lowestBefore(log, sale.from) : 0,
  };
}

/** Is the unit's sale price the one to charge at `now`? Never once `ends_at` has passed. */
export function saleIsLive(unit: StorePricedUnit, window: StoreSaleWindow, now: Date): boolean {
  const price = Number(unit.sale_price) || 0;
  if (price <= 0 || price >= unit.unit_cost || !window.ends_at) return false;
  if (window.ends_at.getTime() <= now.getTime()) return false;
  return !window.starts_at || window.starts_at.getTime() <= now.getTime();
}

/**
 * The price a percentage off may be counted from, or null when none can be
 * claimed: nothing recorded, the price has stood for more than 30 days, or a
 * sale has run since the regular price began.
 */
export function referencePrice(unit: StorePricedUnit, saleLive: boolean, now: Date): number | null {
  const trail = unit.price_trail;
  if (!trail) return null;
  const since = saleLive ? trail.sale_since : trail.since;
  const ref = saleLive ? trail.sale_ref : trail.ref;
  if (!since || ref <= 0 || now.getTime() - since.getTime() > PRICE_LOOKBACK_MS) return null;
  if (!saleLive && trail.sale_since && trail.sale_since.getTime() <= now.getTime()) return null;
  return ref;
}

/* ------------------------------------------------------------------ *
 * The same reading, inside a database query — for shelf filters and sorts.
 * `unit` is a field path ('$$u' or '$'); the two must stay in step.
 * ------------------------------------------------------------------ */

const orZero = (path: string) => ({ $ifNull: [path, 0] });

/** `{ price, off, on_sale, stock }` of one unit at `now`, as an aggregation expression. */
export function pricedUnitExpr(unit: string, now: Date) {
  const field = (name: string) => `${unit}.${name}`;
  const oldest = new Date(now.getTime() - PRICE_LOOKBACK_MS);
  const within = (path: string) => ({ $and: [{ $ne: [{ $ifNull: [path, null] }, null] }, { $gte: [path, oldest] }, { $lte: [path, now] }] });
  return {
    $let: {
      vars: {
        live: {
          $and: [
            { $gt: [orZero(field('sale_price')), 0] },
            { $lt: [orZero(field('sale_price')), field('unit_cost')] },
            { $gt: [{ $ifNull: ['$sale_ends_at', null] }, now] },
            { $lte: [{ $ifNull: ['$sale_starts_at', null] }, now] },
          ],
        },
        ended: { $lte: [{ $ifNull: [field('price_trail.sale_since'), new Date(8.64e15)] }, now] },
      },
      in: {
        $let: {
          vars: {
            price: { $cond: ['$$live', field('sale_price'), field('unit_cost')] },
            ref: {
              $switch: {
                branches: [
                  { case: { $and: ['$$live', within(field('price_trail.sale_since'))] }, then: orZero(field('price_trail.sale_ref')) },
                  {
                    case: { $and: [{ $not: ['$$live'] }, { $not: ['$$ended'] }, within(field('price_trail.since'))] },
                    then: orZero(field('price_trail.ref')),
                  },
                ],
                default: 0,
              },
            },
          },
          in: {
            price: '$$price',
            on_sale: '$$live',
            stock: orZero(field('inventory_count')),
            off: {
              $cond: [
                { $gt: ['$$ref', '$$price'] },
                { $multiply: [{ $divide: [{ $subtract: ['$$ref', '$$price'] }, '$$ref'] }, 100] },
                0,
              ],
            },
          },
        },
      },
    },
  };
}
