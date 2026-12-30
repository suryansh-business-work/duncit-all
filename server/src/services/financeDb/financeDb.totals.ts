import mongoose, { type PipelineStage } from 'mongoose';
import { sharesItsTable } from './financeDb.sources';
import type { CopySource } from './financeDb.table';
import type { Said } from './financeDb.list';
import { OBJECT_ID, Where, refuse, type Field, type Filter, type Place } from './financeDb.where';

/**
 * A MongoDB pipeline that filters records, groups them and adds them up, said in
 * SQL. As with a filter, what cannot be said with the same meaning is refused.
 * Two things may differ: a field of a group that was never written comes back as
 * null, and `$first` of records in no order takes them by their id.
 */
type Kind = 'number' | 'text' | 'id' | 'time' | 'flag';
type Expression = unknown;
type Row = Record<string, unknown>;

/** What an expression is in SQL. It has no kind when it is always null. */
interface Value {
  sql: string;
  kind: Kind | null;
}

/** One column of the answer: a part of the group's `_id`, or a total. */
interface Picked extends Value {
  name: string;
  inId: boolean;
}

export interface Totals extends Said {
  /** Makes what MongoDB would answer out of a row. */
  read(row: Row): Row;
}

const { ObjectId } = mongoose.Types;
const FORMATS: Readonly<Record<string, string>> = { '%Y-%m-%d': 'YYYY-MM-DD', '%Y-%m': 'YYYY-MM' };
const ORDERS: Readonly<Record<string, { sign: string; ofNothing: boolean }>> = {
  $gt: { sign: '>', ofNothing: false },
  $gte: { sign: '>=', ofNothing: false },
  // Nothing comes before everything in MongoDB.
  $lt: { sign: '<', ofNothing: true },
  $lte: { sign: '<=', ofNothing: true },
};
const KINDS: Readonly<Partial<Record<Field['kind'], Kind>>> = { whole: 'number', number: 'number', document: 'text', text: 'text', id: 'id', time: 'time', flag: 'flag' };
const SIGNS: Readonly<Record<string, string>> = { $subtract: ' - ', $add: ' + ', $multiply: ' * ' };
const isPath = (value: Expression): value is string => typeof value === 'string' && value.startsWith('$');
const isObject = (value: unknown): value is Row => typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
/** A pipeline is not read by Mongoose first: an id given as text finds nothing in MongoDB, and would here. */
export const hasIdAsText = (value: unknown): boolean => {
  if (typeof value === 'string') return OBJECT_ID.test(value);
  return (Array.isArray(value) || isObject(value)) && Object.values(value).some(hasIdAsText);
};

const read = (value: unknown, kind: Kind | null): unknown => {
  if (Array.isArray(value)) return value.map((one) => read(one, kind));
  return kind === 'id' && value !== null ? new ObjectId(String(value)) : value;
};

class Adder extends Where {
  private readonly collection: string;
  /** The table that has every record of the collection, if there is one. */
  private readonly table: string | null;
  private readonly shared: boolean;
  private readonly rules: string[] = ['true'];
  private readonly added = new Map<string, Field>();
  /** The list each record is taken apart by, one row for every entry. */
  private unwound: string | null = null;
  private within = '';
  private picked: Picked[] = [];
  private grouped = false;
  /** Whether the `_id` of an answer is one value, an object of several, or left out. */
  private id: 'one' | 'several' | 'none' = 'one';

  constructor(source: CopySource, schema: mongoose.Schema) {
    const [main] = source.tables;
    super(main.rows ? {} : main.columns, schema);
    this.collection = source.collection;
    this.shared = sharesItsTable(source);
    this.table = main.rows ? null : main.name;
  }

  totals(stages: readonly PipelineStage[]): Totals | null {
    return this.orNull(() => {
      const at = stages.findIndex((stage) => '$group' in stage || '$project' in stage);
      if (at === -1) refuse('a pipeline without groups');
      for (const stage of stages.slice(0, at)) this.before(stage);
      const what = stages[at];
      const first = '$group' in what ? this.groups(what.$group) : this.parts((what as PipelineStage.Project).$project);
      this.grouped = true;
      const sql = stages.slice(at + 1).reduce((so, stage) => this.after(so, stage), first);
      return { sql, values: this.values, read: (row) => this.answer(row) };
    });
  }

  private groups({ _id: by, ...totals }: Row): string {
    this.groupBy(by);
    const groups = this.picked.map((_, index) => index + 1);
    for (const [name, total] of Object.entries(totals)) this.pick(name, this.total(total), false);
    const grouping = groups.length > 0 ? ` GROUP BY ${groups.join(', ')}` : ' HAVING count(*) > 0';
    return `${this.select()}${grouping}`;
  }

  /** Some parts of every record, and no groups. */
  private parts({ _id: id, ...others }: Row): string {
    if (id !== 0) refuse('records with their id');
    this.id = 'none';
    for (const [name, one] of Object.entries(others)) this.pick(name, this.shown(this.of(one)), false);
    return this.select();
  }

  private select(): string {
    const columns = this.picked.map(({ sql }, index) => `${sql} AS c${index}`).join(', ');
    return `SELECT ${columns || '1'} FROM ${this.from(columns)}`;
  }

  private from(columns: string): string {
    const rule = this.rules.join(' AND ');
    const original = 'restricted.source_document s';
    const entries = this.unwound ? ` CROSS JOIN LATERAL ${this.entries(this.unwound)} WITH ORDINALITY AS e(doc, place)` : '';
    if (!this.table) return `${original}${entries} WHERE s.collection = '${this.collection}' AND ${rule}`;
    const join = this.shared || [entries, rule, columns].some((part) => part.includes('s.doc')) ? ` JOIN ${original} ON s.collection = '${this.collection}' AND s.id = t.id` : '';
    return `${this.table} t${join}${entries} WHERE ${rule}`;
  }

  /** What is done to the records before they are grouped. */
  private before(stage: PipelineStage): void {
    if ('$match' in stage) {
      if (hasIdAsText(stage.$match)) refuse('an id as text');
      this.rules.push(this.all(stage.$match as Filter));
    } else if ('$addFields' in stage) {
      for (const [name, expression] of Object.entries(stage.$addFields)) {
        const { sql, kind } = this.of(expression);
        this.added.set(name, { sql, kind: kind ?? refuse('a field that is nothing') });
      }
    } else if ('$unwind' in stage && isPath(stage.$unwind) && !this.unwound) {
      this.unwound = stage.$unwind.slice(1);
    } else if ('$sort' in stage) {
      this.within = `${this.sorted(stage.$sort)}, `;
    } else {
      refuse('what comes before the groups');
    }
  }

  protected override field(path: string, wanted?: unknown): Field {
    if (!this.grouped) return this.added.get(path) ?? super.field(path, wanted);
    const name = path.replace(/^_id\./, '');
    const index = this.picked.findIndex((one) => one.name === name);
    return { sql: `g.c${index}`, kind: this.picked[index]?.kind ?? refuse(path) };
  }

  protected override inDocument(path: string, wanted?: unknown): Field {
    return this.grouped ? this.field(path) : super.inDocument(path, wanted);
  }

  protected override place(path: string): Place {
    if (this.grouped) refuse('whether a total is there');
    const list = this.unwound;
    if (!list || !path.startsWith(`${list}.`)) return super.place(path);
    const inside = path.slice(list.length + 1);
    return { doc: 'e.doc', inside, instance: this.instanceIn(list, inside) };
  }

  /** The entries of the list that was taken apart are rows by now. */
  protected override listOf(path: string): string | undefined {
    const list = this.grouped ? undefined : super.listOf(path);
    return list === this.unwound ? undefined : list;
  }

  private pick(name: string, value: Value, inId: boolean): void {
    this.picked.push({ ...value, name, inId });
  }

  /** What the groups are made by. */
  private groupBy(by: Expression): void {
    if (by === null) return;
    const several = isObject(by) && !Object.keys(by)[0].startsWith('$');
    for (const [name, one] of Object.entries(several ? by : { _id: by })) this.pick(name, this.shown(this.of(one)), true);
    if (several) this.id = 'several';
  }

  private answer(row: Row): Row {
    const named = (inId: boolean) => Object.fromEntries(this.picked.flatMap((one, index) => (one.inId === inId ? [[one.name, read(row[`c${index}`], one.kind)]] : [])));
    const id = named(true);
    if (this.id === 'none') return named(false);
    return { _id: this.id === 'one' ? (id._id ?? null) : id, ...named(false) };
  }

  /** What is done to the groups. */
  private after(sql: string, stage: PipelineStage): string {
    if ('$limit' in stage) return `${sql} LIMIT ${Number(stage.$limit)}`;
    if ('$sort' in stage) return `SELECT * FROM (${sql}) g ORDER BY ${this.sorted(stage.$sort)}`;
    if ('$match' in stage) return `SELECT * FROM (${sql}) g WHERE ${this.all(stage.$match as Filter)}`;
    if ('$project' in stage) return this.keep(sql, stage.$project);
    if (!('$count' in stage)) return refuse('what comes after the groups');
    this.id = 'none';
    this.picked = [{ name: stage.$count, sql: '', kind: 'number', inId: false }];
    return `SELECT count(*)::float8 AS c0 FROM (${sql}) g HAVING count(*) > 0`;
  }

  /** Only some of the totals, or how many a set of them has. */
  private keep(sql: string, { _id: _, ...wanted }: Row): string {
    const kept = this.picked.flatMap((one, index): Picked[] => {
      const want = one.inId ? 1 : wanted[one.name];
      if (want === undefined) return [];
      if (want !== 1 && (want as Row).$size !== `$${one.name}`) refuse('a total made of others');
      return [{ ...one, ...(want === 1 ? { sql: `g.c${index}` } : { sql: `cardinality(g.c${index})::float8`, kind: 'number' as const }) }];
    });
    this.picked = kept;
    return `SELECT ${kept.map((one, index) => `${one.sql} AS c${index}`).join(', ')} FROM (${sql}) g`;
  }

  /** A number is handed over as JavaScript has it. */
  private shown({ sql, kind }: Value): Value {
    return { sql: kind === 'number' ? `(${sql})::float8` : sql, kind };
  }

  private total(total: Expression): Value {
    const [[how, what]] = Object.entries(total as Row);
    if (how === '$sum') return this.sum(what);
    const value = this.of(what);
    const { sql, kind } = this.shown(value);
    if (how === '$first' || how === '$last') {
      const all = `array_agg(${sql} ORDER BY ${this.within}${this.table ? 't' : 's'}.id${this.unwound ? ', e.place' : ''})`;
      return { sql: `(${all})[${how === '$first' ? '1' : 'count(*)::int'}]`, kind };
    }
    if (how === '$max' || how === '$min') {
      if (kind === 'flag') refuse('the most of yes and no');
      return this.shown({ sql: `${how.slice(1)}(${value.sql}${kind === 'text' || kind === 'id' ? ' COLLATE "C"' : ''})`, kind });
    }
    if (how !== '$addToSet') return refuse(how);
    // A field that was never written adds nothing, one that is null does.
    const there = isPath(what) ? ` FILTER (WHERE (${this.json(what.slice(1))}) IS NOT NULL)` : '';
    const text = kind === 'text' || kind === 'id' ? '::text' : '';
    return { sql: `coalesce(array_agg(DISTINCT (${sql})${text})${there}, '{}')`, kind };
  }

  private sum(what: Expression): Value {
    if (what === 1) return { sql: 'count(*)::float8', kind: 'number' };
    const { sql, kind } = this.of(what, 0);
    return kind === 'number' ? { sql: `coalesce(sum(${sql}), 0)::float8`, kind } : refuse('a sum of what is no number');
  }

  /** An expression in SQL. `like` is a value of the kind that is wanted, for a field that may be anything. */
  private of(expression: Expression, like?: unknown): Value {
    if (expression === null) return { sql: 'NULL', kind: null };
    if (isPath(expression)) return this.at(expression.slice(1), like);
    if (typeof expression === 'number') return { sql: `${this.value(String(expression))}::numeric`, kind: 'number' };
    if (typeof expression === 'string') return { sql: `${this.value(expression)}::text`, kind: 'text' };
    if (expression instanceof Date) return { sql: `${this.value(expression)}::timestamptz`, kind: 'time' };
    if (!isObject(expression)) return refuse('a constant');
    const [[operator, given]] = Object.entries(expression);
    return this.operation(operator, given, like);
  }

  private at(path: string, like: unknown): Value {
    const column = this.field(path, like);
    if (column.kind === 'paise') return { sql: `(${column.sql} / 100.0)`, kind: 'number' };
    // A column has nothing where the text is blank; the original tells them apart.
    const { sql, kind } = column.kind === 'text' && !this.added.has(path) ? this.inDocument(path) : column;
    return { sql, kind: KINDS[kind] ?? refuse('a list') };
  }

  private operation(operator: string, given: unknown, like: unknown): Value {
    if (operator === '$sum') return this.sumOfList(given);
    if (operator === '$toLower') return this.small(given);
    if (operator === '$ifNull') return this.firstOf(given as Expression[], like);
    if (operator === '$cond') return this.choice(given, like);
    if (SIGNS[operator]) return this.sums(SIGNS[operator], given as Expression[]);
    if (operator === '$dateToString') return this.day(given as Row);
    return { sql: this.test(operator, given), kind: 'flag' };
  }

  /** MongoDB knows only the letters A to Z here, and makes a blank text of nothing. */
  private small(what: unknown): Value {
    const { sql, kind } = this.of(what);
    return kind === 'text' ? { sql: `lower(coalesce(${sql}, '') COLLATE "C")`, kind } : refuse('small letters of what is no text');
  }

  /** One field of every entry of a list, added up. */
  private sumOfList(what: unknown): Value {
    const [list, inside] = isPath(what) ? what.slice(1).split('.') : refuse('a sum of several');
    if (this.instanceIn(list, inside) !== 'Number') refuse('a sum of what is no number');
    const number = ['$numberInt', '$numberDouble', '$numberLong'].map((type) => `one.doc #>> '{${inside},${type}}'`).join(', ');
    return { sql: `(SELECT coalesce(sum(coalesce(${number})::numeric), 0) FROM ${this.entries(list)} AS one(doc))`, kind: 'number' };
  }

  /** Several values that have to be of one kind. */
  private alike(given: readonly Expression[], like: unknown): { sqls: string[]; kind: Kind | null } {
    const values = given.map((one) => this.of(one, like ?? given.find((other) => typeof other === 'number')));
    const kinds = new Set(values.flatMap(({ kind }) => kind ?? []));
    if (kinds.size > 1) refuse('values of several kinds');
    return { sqls: values.map(({ sql }) => sql), kind: [...kinds][0] ?? null };
  }

  private firstOf(given: readonly Expression[], like: unknown): Value {
    const { sqls, kind } = this.alike(given, like);
    return { sql: `coalesce(${sqls.join(', ')})`, kind };
  }

  private choice(given: unknown, like: unknown): Value {
    const [condition, then, otherwise] = Array.isArray(given) ? given : refuse('a choice said another way');
    const { sqls, kind } = this.alike([then, otherwise], like);
    return { sql: `CASE WHEN ${this.condition(condition)} THEN ${sqls[0]} ELSE ${sqls[1]} END`, kind };
  }

  private sums(sign: string, given: readonly Expression[]): Value {
    const { sqls, kind } = this.alike(given, 0);
    return kind === 'number' ? { sql: `(${sqls.join(sign)})`, kind } : refuse('a sum of what is no number');
  }

  private day({ format, date, timezone = 'UTC' }: Row): Value {
    const { sql, kind } = this.of(date);
    const pattern = FORMATS[String(format)] ?? refuse('a way to write a day');
    return kind === 'time' ? { sql: `to_char(${sql} AT TIME ZONE ${this.value(timezone)}::text, '${pattern}')`, kind: 'text' } : refuse('a day of what is no time');
  }

  private condition(condition: Expression): string {
    if (isPath(condition)) {
      const { sql, kind } = this.at(condition.slice(1), true);
      return kind === 'flag' ? `coalesce(${sql}, false)` : refuse('whether something is there');
    }
    const [[operator, given]] = isObject(condition) ? Object.entries(condition) : refuse('a condition');
    return this.test(operator, given);
  }

  /** Always true or false, never unknown. */
  private test(operator: string, given: unknown): string {
    if (!Array.isArray(given)) return refuse(operator);
    if (operator === '$and' || operator === '$or') return `(${given.map((one) => this.condition(one)).join(operator === '$and' ? ' AND ' : ' OR ')})`;
    const [a, b] = given;
    if (operator === '$in' && Array.isArray(b)) return `(${b.map((one) => this.same(a, one)).join(' OR ')})`;
    if (isPath(b) || isObject(b)) refuse('a comparison of two fields');
    if (operator === '$eq') return this.same(a, b);
    if (operator === '$ne') return `NOT ${this.same(a, b)}`;
    const { sign, ofNothing } = ORDERS[operator] ?? refuse(operator);
    const { sqls, kind } = this.alike([a, b], b);
    // Everything there is comes after nothing.
    if (b === null && operator === '$gt') return `(${sqls[0]} IS NOT NULL)`;
    if (b === null || kind === 'text') refuse('an order of what is no number');
    return `coalesce(${sqls[0]} ${sign} ${sqls[1]}, ${ofNothing})`;
  }

  private same(a: Expression, b: unknown): string {
    if (b === null) {
      // A field that was never written is not null in a pipeline.
      return isPath(a) ? `coalesce(json_typeof(${this.json(a.slice(1))}) = 'null', false)` : `(${this.of(a).sql} IS NULL)`;
    }
    const { sqls } = this.alike([a, b], b);
    return `coalesce(${sqls[0]} = ${sqls[1]}, false)`;
  }
}

/** A pipeline over these records in SQL, or null when it cannot be said. */
export const sayTotals = (source: CopySource, schema: mongoose.Schema, stages: readonly PipelineStage[]): Totals | null => new Adder(source, schema).totals(stages);

/** The pipelines of a `$facet` at the end, each with what comes before it, by their names. */
export function facetsOf(stages: readonly PipelineStage[]): [string, PipelineStage[]][] | null {
  const last = stages.at(-1);
  return last && '$facet' in last ? Object.entries(last.$facet).map(([name, own]) => [name, [...stages.slice(0, -1), ...own]]) : null;
}
