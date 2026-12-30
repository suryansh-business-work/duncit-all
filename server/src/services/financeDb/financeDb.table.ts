import type { Column, ColumnKind } from './financeDb.columns';

/** What was worked out about a record before it was copied: read as `made.<name>`, so it is never mistaken for what MongoDB says. */
export type Made = Readonly<Record<string, unknown>>;

/** What the row makers look at; every other field is read by its path. */
export interface MongoRecord {
  [field: string]: unknown;
  _id?: unknown;
  type?: string;
  source?: string;
  amount?: number;
  status?: string;
  user_id?: unknown;
  expires_at?: unknown;
  refunded_at?: unknown;
  target_type?: string | null;
  metadata?: { [field: string]: unknown; store?: { channel?: string | null } | null } | null;
  steps?: readonly object[] | null;
  refund?: { status?: string } | null;
  refunds?: readonly object[] | null;
  allocations?: readonly object[] | null;
  payout?: { previous_payout_ids?: readonly string[] | null } | null;
  made?: Made;
}

export interface CopyTable {
  /** With its schema: `finance.payment`. */
  name: string;
  /** Its primary key. */
  key: readonly string[];
  /** The column holding the id of the MongoDB record a row came from. */
  parent: string;
  columns: Readonly<Record<string, Column>>;
  /** What to work out about a record first. */
  made?: (record: MongoRecord) => Made;
  /** The rows one record makes, when that is not always exactly one. */
  rows?: (record: MongoRecord) => MongoRecord[];
}

/** One MongoDB collection and the tables its records become. A table may be shared: refunds of every shop are in one. */
export interface CopySource {
  collection: string;
  tables: readonly CopyTable[];
}

/** One row, only when the record has what the table is about. */
export const when = (has: (record: MongoRecord) => unknown) => (record: MongoRecord) => (has(record) ? [record] : []);

type Columns = Record<string, Column>;

/** Columns named as MongoDB names them. */
export const same = (kind: ColumnKind, ...fields: string[]): Columns => Object.fromEntries(fields.map((field) => [field, [kind, field]]));

/** Rupees in MongoDB, whole paise here: `amount` becomes `amount_paise`. */
export const inPaise = (...fields: string[]): Columns => Object.fromEntries(fields.map((field) => [`${field}_paise`, ['paise', field]]));

/** Every field of one inner object, with its name in front: `payout.utr` becomes `payout_utr`. */
export const inside = (kind: ColumnKind, object: string, ...fields: string[]): Columns =>
  Object.fromEntries(fields.map((field) => [`${object}_${field}`, [kind, `${object}.${field}`]]));

export const ID: Columns = { id: ['id', '_id'] };
export const STAMPS: Columns = same('time', 'created_at', 'updated_at');
