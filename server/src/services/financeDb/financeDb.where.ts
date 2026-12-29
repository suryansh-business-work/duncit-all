import { Types, type Schema } from 'mongoose';
import type { ColumnKind } from './financeDb.columns';
import type { CopyTable } from './financeDb.table';

/**
 * A MongoDB filter said in SQL, for the records of one collection: `t` is their
 * table and `s.doc` the record as MongoDB had it. Whatever cannot be said with
 * exactly the same meaning is refused, and MongoDB is asked instead.
 */
export type Filter = Record<string, unknown>;

class CannotSay extends Error {}
const refuse = (what: string): never => {
  throw new CannotSay(what);
};

/** A field as a column, or inside the original record. */
interface Field {
  sql: string;
  kind: ColumnKind | 'document';
}

const OBJECT_ID = /^[0-9a-f]{24}$/i;
const COMPARES: Readonly<Record<string, string>> = { $gt: '>', $gte: '>=', $lt: '<', $lte: '<=' };
const TEXTS: ReadonlySet<string> = new Set(['text', 'document']);
const LISTS: ReadonlySet<string | undefined> = new Set(['Array', 'DocumentArray', 'Map']);
const NUMBERS: ReadonlySet<string> = new Set(['paise', 'number', 'whole']);

/** The way to a field inside the original record. */
const steps = (path: string, ...inside: string[]): string => (/^[\w.]+$/.test(path) ? `'{${[path.replaceAll('.', ','), ...inside].join(',')}}'` : refuse('a name'));

/** A field without a column of its own, read from the original record: how EJSON writes each type there. */
const READ: Readonly<Record<string, { kind: Field['kind']; sql: (path: string) => string }>> = {
  String: { kind: 'document', sql: (path) => `(s.doc #>> ${steps(path)})` },
  Mixed: { kind: 'document', sql: (path) => `(s.doc #>> ${steps(path)})` },
  ObjectId: { kind: 'id', sql: (path) => `(s.doc #>> ${steps(path, '$oid')})` },
  Boolean: { kind: 'flag', sql: (path) => `(s.doc #>> ${steps(path)})::boolean` },
  Date: { kind: 'time', sql: (path) => `to_timestamp((s.doc #>> ${steps(path, '$date,$numberLong')})::numeric / 1000.0)` },
  Number: {
    kind: 'number',
    sql: (path) => `coalesce(${['$numberInt', '$numberDouble', '$numberLong'].map((type) => `s.doc #>> ${steps(path, type)}`).join(', ')})::numeric`,
  },
};

/** What a search regex looks for, when it is only words in either case. Any other regex is refused. */
function wordsOf(regex: RegExp): string {
  const words = regex.source.replaceAll(/\\([.*+?^${}()|[\]\\/])/g, '$1');
  const plain = words.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
  const same = regex.flags === 'i' && new RegExp(plain, 'i').source === regex.source;
  return same ? words : refuse('a pattern');
}

export class Where {
  readonly values: unknown[] = [];
  private readonly columns = new Map<string, Field>();

  constructor(
    columns: CopyTable['columns'],
    private readonly schema: Schema
  ) {
    for (const [name, [kind, path]] of Object.entries(columns)) this.columns.set(path, { sql: `t."${name}"`, kind });
  }

  /** The filter in SQL, or null when it cannot be said. */
  say(filter: Filter): string | null {
    return this.orNull(() => this.all(filter));
  }

  /** The order in SQL. MongoDB puts what is empty first, and compares text by its characters alone. A blank text counts as empty here. */
  order(sort: Record<string, 1 | -1>): string | null {
    return this.orNull(() =>
      Object.entries(sort)
        .map(([path, direction]) => {
          const { sql, kind } = this.field(path);
          if (kind === 'list' || kind === 'json') refuse('an order by a list');
          return `${sql}${TEXTS.has(kind) ? ' COLLATE "C"' : ''} ${direction === 1 ? 'ASC NULLS FIRST' : 'DESC NULLS LAST'}`;
        })
        .join(', ')
    );
  }

  private orNull(say: () => string): string | null {
    try {
      return say();
    } catch (error) {
      if (error instanceof CannotSay) return null;
      throw error;
    }
  }

  private value(value: unknown): string {
    this.values.push(value);
    return `$${this.values.length}`;
  }

  private field(path: string): Field {
    return this.columns.get(path) ?? this.inDocument(path);
  }

  /** A field inside a list is refused: MongoDB would look at every entry. */
  private inDocument(path: string): Field {
    const above = path.split('.').map((_, depth, all) => this.schema.path(all.slice(0, depth).join('.'))?.instance);
    if (above.some((instance) => LISTS.has(instance))) refuse('a field inside a list');
    const { kind, sql } = READ[this.schema.path(path)?.instance] ?? refuse(path);
    return { kind, sql: sql(path) };
  }

  private all(filter: Filter): string {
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

  private compare(path: string, operator: string, value: unknown): string {
    if (operator === '$eq') return this.equals(path, value);
    if (operator === '$ne') return `(${this.equals(path, value)}) IS NOT TRUE`;
    if (operator === '$in') return this.oneOf(path, value as unknown[]);
    if (operator === '$nin') return `(${this.oneOf(path, value as unknown[])}) IS NOT TRUE`;
    if (operator === '$exists') return `(s.doc #> ${steps(path)}) IS ${value ? 'NOT NULL' : 'NULL'}`;
    const sign = COMPARES[operator] ?? refuse(operator);
    const { sql, kind } = this.field(path);
    if (kind === 'document') return `(${this.typeOf(path)} = 'string' AND ${sql} COLLATE "C" ${sign} ${this.wanted(kind, value)})`;
    return `${sql}${kind === 'text' ? ' COLLATE "C"' : ''} ${sign} ${this.wanted(kind, value)}`;
  }

  private oneOf(path: string, values: readonly unknown[]): string {
    const { sql, kind } = this.field(path);
    if ((kind === 'text' || kind === 'id') && values.length > 0 && values.every((value) => this.fits(kind, value))) return `${sql} = ANY (${this.value(values.map(String))}::text[])`;
    return values.length > 0 ? `(${values.map((value) => this.equals(path, value)).join(' OR ')})` : 'false';
  }

  private typeOf(path: string): string {
    return `json_typeof(s.doc #> ${steps(path)})`;
  }

  private equals(path: string, value: unknown): string {
    if (value instanceof RegExp) return this.contains(path, wordsOf(value));
    const field = this.field(path);
    // A column cannot tell an empty text from none at all; the original can.
    const { sql, kind } = field.kind === 'text' && (value === null || value === '') ? this.inDocument(path) : field;
    if (value === null) return `${sql} IS NULL`;
    // Also true for a list that has it, as in MongoDB.
    if (kind === 'document') return `(s.doc #> ${steps(path)})::jsonb @> to_jsonb(${this.wanted(kind, value)})`;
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
