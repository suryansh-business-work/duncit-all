import { Types, type Schema } from 'mongoose';
import { escapedSearchRegex } from '@utils/table-query';
import type { ColumnKind } from './financeDb.columns';
import type { CopyTable } from './financeDb.table';

/**
 * A MongoDB filter said in SQL, for the records of one collection: `t` is their
 * table and `s.doc` the record as MongoDB had it. Whatever cannot be said with
 * exactly the same meaning is refused, and MongoDB is asked instead.
 */
export type Filter = Record<string, unknown>;

export class CannotSay extends Error {}
export const refuse = (what: string): never => {
  throw new CannotSay(what);
};

/** A field as a column, or inside the original record. */
export interface Field {
  sql: string;
  kind: ColumnKind | 'document';
}

/** Where a field is written: in which JSON, how to get there, and of what type it is. */
export interface Place {
  doc: string;
  inside: string;
  instance?: string;
}

export const OBJECT_ID = /^[0-9a-f]{24}$/i;
const COMPARES: Readonly<Record<string, string>> = { $gt: '>', $gte: '>=', $lt: '<', $lte: '<=' };
const TEXTS: ReadonlySet<string> = new Set(['text', 'document']);
const LISTS: ReadonlySet<string | undefined> = new Set(['Array', 'Map']);
/** What a list of objects says its entries are. */
function entriesOf(schema: Schema, list: string): Schema | undefined {
  const field = schema.path(list) as { instance?: string; schema?: Schema } | undefined;
  return LISTS.has(field?.instance) ? field?.schema : undefined;
}
/** Whether something above this field is a list. */
const isInList = (schema: Schema, path: string): boolean => path.split('.').some((_, depth, all) => depth > 0 && LISTS.has(schema.path(all.slice(0, depth).join('.'))?.instance));
/** What is true of a list when it is true of one entry, and what is true when it is true of none. */
const OF_ONE: ReadonlySet<string> = new Set(['$eq', '$in', '$gt', '$gte', '$lt', '$lte']);
const OF_NONE: Readonly<Record<string, string>> = { $ne: '$eq', $nin: '$in' };
const NUMBERS: ReadonlySet<string> = new Set(['paise', 'number', 'whole']);

/** The way to a field inside the original record. */
export const steps = (path: string, ...inside: string[]): string => (/^[\w.]+$/.test(path) ? `'{${[path.replaceAll('.', ','), ...inside].join(',')}}'` : refuse('a name'));

/** A field without a column of its own, read from the original record: how EJSON writes each type there. */
const READ: Readonly<Record<string, { kind: Field['kind']; sql: (at: Place) => string }>> = {
  String: { kind: 'document', sql: ({ doc, inside }) => `(${doc} #>> ${steps(inside)})` },
  Mixed: { kind: 'document', sql: ({ doc, inside }) => `(${doc} #>> ${steps(inside)})` },
  ObjectId: { kind: 'id', sql: ({ doc, inside }) => `(${doc} #>> ${steps(inside, '$oid')})` },
  Boolean: { kind: 'flag', sql: ({ doc, inside }) => `(${doc} #>> ${steps(inside)})::boolean` },
  Date: { kind: 'time', sql: ({ doc, inside }) => `to_timestamp((${doc} #>> ${steps(inside, '$date,$numberLong')})::numeric / 1000.0)` },
  Number: {
    kind: 'number',
    sql: ({ doc, inside }) => `coalesce(${['$numberInt', '$numberDouble', '$numberLong'].map((type) => `${doc} #>> ${steps(inside, type)}`).join(', ')})::numeric`,
  },
};

/** What a search regex looks for, when it is only words in either case. Any other regex is refused. */
function wordsOf(regex: RegExp): string {
  const words = regex.source.replaceAll(/\\([.*+?^${}()|[\]\\/])/g, '$1');
  const same = regex.flags === 'i' && escapedSearchRegex(words).source === regex.source;
  return same ? words : refuse('a pattern');
}

export class Where {
  readonly values: unknown[] = [];
  private readonly columns = new Map<string, Field>();
  /** The list whose entries are looked at one by one, as `one.doc`. */
  private looked: string | null = null;

  constructor(
    columns: CopyTable['columns'],
    protected readonly schema: Schema
  ) {
    for (const [name, [kind, path]] of Object.entries(columns)) this.columns.set(path, { sql: `t."${name}"`, kind });
  }

  /** The filter in SQL, or null when it cannot be said. */
  say(filter: Filter): string | null {
    return this.orNull(() => this.all(filter));
  }

  /** The order in SQL, or null when it cannot be said. */
  order(sort: Record<string, 1 | -1>): string | null {
    return this.orNull(() => this.sorted(sort));
  }

  /** MongoDB puts what is empty first, and compares text by its characters alone. A blank text counts as empty here. */
  protected sorted(sort: Record<string, unknown>): string {
    return Object.entries(sort)
      .map(([path, direction]) => {
        const { sql, kind } = this.field(path);
        if (kind === 'list' || kind === 'json') refuse('an order by a list');
        return `${sql}${TEXTS.has(kind) ? ' COLLATE "C"' : ''} ${direction === 1 ? 'ASC NULLS FIRST' : 'DESC NULLS LAST'}`;
      })
      .join(', ');
  }

  protected orNull<Said>(say: () => Said): Said | null {
    try {
      return say();
    } catch (error) {
      if (error instanceof CannotSay) return null;
      throw error;
    }
  }

  protected value(value: unknown): string {
    this.values.push(value);
    return `$${this.values.length}`;
  }

  protected field(path: string, wanted?: unknown): Field {
    return this.columns.get(path) ?? this.inDocument(path, wanted);
  }

  /** A field that may be anything is a number when a number is wanted of it. */
  protected inDocument(path: string, wanted?: unknown): Field {
    const place = this.place(path);
    const { kind, sql } = READ[(place.instance === 'Mixed' && typeof wanted === 'number' ? 'Number' : place.instance) ?? ''] ?? refuse(path);
    return { kind, sql: sql(place) };
  }

  /** The type of a field in the entries of a list. */
  protected instanceIn(list: string, inside: string): string | undefined {
    const entry = entriesOf(this.schema, list);
    return entry && !isInList(entry, inside) ? entry.path(inside)?.instance : undefined;
  }

  /** The entries of a list, none when it is no list. */
  protected entries(list: string): string {
    const json = `s.doc #> ${steps(list)}`;
    return `json_array_elements(CASE json_typeof(${json}) WHEN 'array' THEN ${json} END)`;
  }

  /** A field inside a list is refused, unless its entries are looked at one by one. */
  protected place(path: string): Place {
    if (this.looked) {
      const inside = path.slice(this.looked.length + 1);
      return { doc: 'one.doc', inside, instance: this.instanceIn(this.looked, inside) };
    }
    // The first entry, the second: this says where it is.
    if (/\.\d+$/.test(path)) return { doc: 's.doc', inside: path };
    if (isInList(this.schema, path)) refuse('a field inside a list');
    return { doc: 's.doc', inside: path, instance: this.schema.path(path)?.instance };
  }

  /** The field as JSON. */
  protected json(path: string): string {
    const { doc, inside } = this.place(path);
    return `${doc} #> ${steps(inside)}`;
  }

  protected all(filter: Filter): string {
    const parts = Object.entries(filter).map(([key, condition]) => this.one(key, condition));
    return parts.length > 0 ? parts.join(' AND ') : 'true';
  }

  private one(key: string, condition: unknown): string {
    if (key === '$and' || key === '$or') {
      const parts = (condition as Filter[]).map((part) => `(${this.all(part)})`);
      return `(${parts.join(key === '$and' ? ' AND ' : ' OR ')})`;
    }
    if (key.startsWith('$')) refuse(key);
    const isOperators = typeof condition === 'object' && condition !== null && Object.getPrototypeOf(condition) === Object.prototype;
    const operators = isOperators ? Object.entries(condition) : [['$eq', condition] as const];
    return operators.map(([operator, value]) => this.compare(key, operator, value)).join(' AND ');
  }

  /** The list a field is an entry's part of. */
  protected listOf(path: string): string | undefined {
    const [list, ...inside] = path.split('.');
    return !this.looked && entriesOf(this.schema, list) && !/^\d*$/.test(inside.join('.')) ? list : undefined;
  }

  /** True when one entry of the list fits, as in MongoDB; `$ne` and `$nin` are true when none does. */
  private inList(list: string, path: string, operator: string, value: unknown): string {
    const of = OF_NONE[operator] ?? operator;
    if (!OF_ONE.has(of) || [value].flat().includes(null)) refuse('this of a list');
    this.looked = list;
    try {
      const found = `EXISTS (SELECT FROM ${this.entries(list)} AS one(doc) WHERE ${this.compare(path, of, value)})`;
      return of === operator ? found : `NOT ${found}`;
    } finally {
      this.looked = null;
    }
  }

  private compare(path: string, operator: string, value: unknown): string {
    const list = this.listOf(path);
    if (list) return this.inList(list, path, operator, value);
    if (operator === '$eq') return this.equals(path, value);
    if (operator === '$ne') return `(${this.equals(path, value)}) IS NOT TRUE`;
    if (operator === '$in') return this.oneOf(path, value as unknown[]);
    if (operator === '$nin') return `(${this.oneOf(path, value as unknown[])}) IS NOT TRUE`;
    if (operator === '$exists') return `(${this.json(path)}) IS ${value ? 'NOT NULL' : 'NULL'}`;
    const sign = COMPARES[operator] ?? refuse(operator);
    const { sql, kind } = this.field(path, value);
    if (kind === 'document') return `(${this.typeOf(path)} = 'string' AND ${sql} COLLATE "C" ${sign} ${this.wanted(kind, value)})`;
    return `${sql}${kind === 'text' ? ' COLLATE "C"' : ''} ${sign} ${this.wanted(kind, value)}`;
  }

  private oneOf(path: string, values: readonly unknown[]): string {
    const { sql, kind } = this.field(path);
    if ((kind === 'text' || kind === 'id') && values.length > 0 && values.every((value) => this.fits(kind, value))) return `${sql} = ANY (${this.value(values.map(String))}::text[])`;
    return values.length > 0 ? `(${values.map((value) => this.equals(path, value)).join(' OR ')})` : 'false';
  }

  private typeOf(path: string): string {
    return `json_typeof(${this.json(path)})`;
  }

  private equals(path: string, value: unknown): string {
    if (value instanceof RegExp) return this.contains(path, wordsOf(value));
    const field = this.field(path, value);
    // A column cannot tell an empty text from none at all; the original can.
    const { sql, kind } = field.kind === 'text' && (value === null || value === '') ? this.inDocument(path) : field;
    if (value === null) return `${sql} IS NULL`;
    // Also true for a list that has it, as in MongoDB.
    if (kind === 'document') return `(${this.json(path)})::jsonb @> to_jsonb(${this.wanted(kind, value)})`;
    return `${sql} = ${this.wanted(kind, value)}`;
  }

  /** Text that has these words somewhere, in either case. A number, a date and an id are never text. */
  private contains(path: string, words: string): string {
    const { sql, kind } = this.field(path);
    if (kind === 'list' || kind === 'json') refuse('words in a list');
    if (!TEXTS.has(kind)) return 'false';
    // Knows the two cases of every letter, not only of A to Z.
    const small = (text: string) => `lower(${text} COLLATE "pg_c_utf8")`;
    const found = `strpos(${small(sql)}, ${small(`${this.value(words)}::text`)}) > 0`;
    return kind === 'text' ? found : `(${this.typeOf(path)} = 'string' AND ${found})`;
  }

  private fits(kind: Field['kind'], value: unknown): boolean {
    if (kind === 'id') return value instanceof Types.ObjectId || (typeof value === 'string' && OBJECT_ID.test(value));
    if (kind === 'text') return typeof value === 'string' && value !== '';
    if (kind === 'document') return typeof value === 'string';
    if (NUMBERS.has(kind)) return typeof value === 'number' && Number.isFinite(value);
    if (kind === 'time') return value instanceof Date;
    return kind === 'flag' && typeof value === 'boolean';
  }

  /** The other side of a comparison. A value of another kind than the field is refused. */
  private wanted(kind: Field['kind'], value: unknown): string {
    if (!this.fits(kind, value)) refuse('a value of another kind');
    if (kind === 'id') return `${this.value(String(value).toLowerCase())}::text`;
    if (kind === 'time') return `${this.value(value)}::timestamptz`;
    if (kind === 'flag') return `${this.value(value)}::boolean`;
    if (NUMBERS.has(kind)) return `${this.value(String(value))}::numeric${kind === 'paise' ? ' * 100' : ''}`;
    return `${this.value(value)}::text`;
  }
}
