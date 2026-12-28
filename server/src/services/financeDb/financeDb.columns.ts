import { Types } from 'mongoose';
import { toPaise } from '@utils/money';

/**
 * How one MongoDB value becomes one PostgreSQL value.
 *
 * MongoDB kept whatever was written: a date as text, an amount with a stray
 * decimal, an id that is not one. Nothing is guessed here. A value that does not
 * fit is left empty and reported, and the original record is kept beside it.
 */
export type ColumnKind = 'id' | 'text' | 'paise' | 'number' | 'whole' | 'time' | 'flag' | 'list' | 'json';

/** The kind, and where the value is in the record: `metadata.shipping.total`. */
export type Column = readonly [kind: ColumnKind, path: string];

export const SQL_TYPE: Record<ColumnKind, string> = {
  id: 'text',
  text: 'text',
  paise: 'bigint',
  number: 'numeric',
  whole: 'bigint',
  time: 'timestamptz',
  flag: 'boolean',
  list: 'text[]',
  json: 'jsonb',
};

/** A value ready to be written, or what is wrong with it. Never the value itself: it may be personal. */
export type Reading = { value: unknown; problem?: string };

const OBJECT_ID = /^[0-9a-f]{24}$/;
/** PostgreSQL text cannot hold this character. */
const NUL = '\u0000';
/** A tenth of a paisa: closer than this is only how a computer stores a decimal. */
const PAISA_NOISE = 0.1;

const refuse = (problem: string): Reading => ({ value: null, problem });

function readText(value: unknown): Reading {
  if (value instanceof Types.ObjectId) return { value: value.toHexString() };
  if (typeof value === 'object') return refuse('Expected text');
  const text = String(value);
  if (text === '') return { value: null };
  return text.includes(NUL) ? { value: text.replaceAll(NUL, ''), problem: 'Had a character PostgreSQL cannot store' } : { value: text };
}

function readNumber(value: unknown): Reading {
  const number = typeof value === 'boolean' || value === '' ? Number.NaN : Number(value);
  return Number.isFinite(number) ? { value: number } : refuse('Expected a number');
}

const READERS: Record<ColumnKind, (value: unknown) => Reading> = {
  id: (value) => {
    const id = String(value).toLowerCase();
    if (id === '') return { value: null };
    return OBJECT_ID.test(id) ? { value: id } : refuse('Expected a record id');
  },
  text: readText,
  number: readNumber,
  whole: (value) => {
    const read = readNumber(value);
    return read.problem || Number.isSafeInteger(read.value) ? read : refuse('Expected a whole number');
  },
  paise: (value) => {
    const read = readNumber(value);
    if (read.problem) return read;
    const paise = toPaise(read.value);
    if (!Number.isSafeInteger(paise)) return refuse('Amount is too large');
    const exact = Math.abs(Number(read.value) * 100 - paise) < PAISA_NOISE;
    return exact ? { value: paise } : { value: paise, problem: 'Had less than a paisa, rounded' };
  },
  time: (value) => {
    if (value === '') return { value: null };
    const time = value instanceof Date ? value : new Date(typeof value === 'string' ? value : Number.NaN);
    return Number.isNaN(time.getTime()) ? refuse('Expected a date') : { value: time.toISOString() };
  },
  flag: (value) => (typeof value === 'boolean' ? { value } : refuse('Expected yes or no')),
  list: (value) => (Array.isArray(value) ? { value: value.map((entry) => readText(entry).value ?? '') } : refuse('Expected a list')),
  json: (value) => ({ value }),
};

const at = (record: unknown, path: string): unknown =>
  path.split('.').reduce<unknown>((inside, key) => (inside as Record<string, unknown> | null | undefined)?.[key], record);

/** Read one column out of a record. A missing value is simply empty, never a problem. */
export function readColumn(record: unknown, [kind, path]: Column): Reading {
  const value = at(record, path);
  return value === null || value === undefined ? { value: null } : READERS[kind](value);
}
