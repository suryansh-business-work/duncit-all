import mongoose from 'mongoose';
import { INTEL_LIMITS, SENSITIVE_FIELD_PATTERN } from '../../intel.constants';
import { isSensitiveField } from './mongo.protected';

/**
 * The safety rules for live database access. Pure functions, so every rule is
 * unit-tested: what a read may contain, what a write may do, and what is
 * stripped from anything returned to the model or shown on screen.
 */

/** Operators that run code, write, or turn field names into values (which would carry a protected field past redaction); refused anywhere in a query. */
const FORBIDDEN_KEYS = new Set(['$where', '$function', '$accumulator', '$out', '$merge', '$objectToArray', '$getField']);
const READ_STAGES = new Set(['$match', '$group', '$project', '$sort', '$limit', '$skip', '$count', '$unwind', '$addFields', '$set', '$unset', '$sortByCount', '$facet', '$bucket', '$lookup', '$replaceRoot']);
export const WRITE_OPERATIONS = ['insertOne', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany'] as const;
export type WriteOperation = (typeof WRITE_OPERATIONS)[number];
const UPDATE_OPERATORS = new Set(['$set', '$unset', '$inc', '$push', '$pull', '$addToSet', '$pop', '$rename', '$min', '$max', '$currentDate', '$mul']);

export class UnsafeQueryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafeQueryError';
  }
}

/** Walks any JSON value and refuses forbidden operators at any depth. */
export function assertNoForbidden(value: unknown, path = ''): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertNoForbidden(v, `${path}[${i}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key)) {
        const where = path ? ' (at ' + path + ')' : '';
        throw new UnsafeQueryError(`${key} is not allowed${where}`);
      }
      assertNoForbidden(inner, path ? `${path}.${key}` : key);
    }
  }
}

/** `bank_account.ifsc`, `$bank_account.ifsc`, `$$ROOT.pan_number`: the segments of a field path. */
const segmentsOf = (path: string): string[] => path.replace(/^\$+/, '').split('.');

function assertFieldAllowed(path: string): void {
  const field = segmentsOf(path).find(isSensitiveField);
  if (field) throw new UnsafeQueryError(`The field "${field}" is protected and cannot be used in a query.`);
}

/** $lookup keys whose plain string is a field name rather than a value. */
const FIELD_NAME_KEYS = new Set(['localField', 'foreignField']);

/**
 * Refuses a protected field anywhere in a query. Results are redacted by field
 * name, so without this a query could rename a protected field, group by it, or
 * test its value one filter at a time.
 */
export function assertNoSensitiveFields(value: unknown, key = ''): void {
  if (typeof value === 'string') {
    if (value.startsWith('$') || FIELD_NAME_KEYS.has(key)) assertFieldAllowed(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) assertNoSensitiveFields(item);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [name, inner] of Object.entries(value)) {
    if (!name.startsWith('$')) assertFieldAllowed(name);
    assertNoSensitiveFields(inner, name);
  }
}

/** Extended JSON from the model (`{"$oid": …}`, `{"$date": …}`) into BSON values. */
export function fromExtendedJson<T>(value: unknown): T {
  return mongoose.mongo.BSON.EJSON.deserialize((value ?? {}) as Record<string, unknown>, { relaxed: true }) as T;
}

type MayRead = (collection: string) => boolean;

function assertLookup(lookup: { from?: unknown; pipeline?: unknown } | undefined, mayRead: MayRead): void {
  if (typeof lookup?.from !== 'string' || !mayRead(lookup.from)) throw new UnsafeQueryError('$lookup may only read permitted collections');
  if (lookup.pipeline !== undefined) assertStages(lookup.pipeline, mayRead);
}

/** Every stage of a pipeline, and of the pipelines inside its $lookup and $facet stages. */
function assertStages(pipeline: unknown, mayRead: MayRead): asserts pipeline is Record<string, unknown>[] {
  if (!Array.isArray(pipeline)) throw new UnsafeQueryError('pipeline must be an array of stages');
  if (pipeline.length > 20) throw new UnsafeQueryError('A pipeline can have at most 20 stages');
  for (const stage of pipeline as Record<string, unknown>[]) {
    const keys = Object.keys(stage ?? {});
    const name = keys[0];
    if (keys.length !== 1 || !name || !READ_STAGES.has(name)) throw new UnsafeQueryError(`Stage ${name ?? '(empty)'} is not allowed in a read`);
    if (name === '$lookup') assertLookup(stage.$lookup as { from?: unknown; pipeline?: unknown } | undefined, mayRead);
    if (name === '$facet') for (const inner of Object.values((stage.$facet ?? {}) as object)) assertStages(inner, mayRead);
  }
}

/** A read-only pipeline over the collections `mayRead` accepts, capped in size. */
export function sanitizePipeline(pipeline: unknown, mayRead: MayRead, limit: number): Record<string, unknown>[] {
  assertNoForbidden(pipeline);
  assertNoSensitiveFields(pipeline);
  assertStages(pipeline, mayRead);
  return [...pipeline, { $limit: Math.min(limit, INTEL_LIMITS.maxQueryRows) }];
}

export function assertWriteShape(operation: string, filter: unknown, payload: unknown): asserts operation is WriteOperation {
  if (!(WRITE_OPERATIONS as readonly string[]).includes(operation)) throw new UnsafeQueryError(`Unknown write operation ${operation}`);
  assertNoForbidden(filter);
  assertNoForbidden(payload);
  if (operation === 'insertOne') {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new UnsafeQueryError('insertOne needs one document');
    if (Object.keys(payload).some((k) => k.startsWith('$'))) throw new UnsafeQueryError('A document cannot contain operators');
    return;
  }
  if (!filter || typeof filter !== 'object' || Object.keys(filter).length === 0) {
    throw new UnsafeQueryError(`${operation} needs a non-empty filter — writes to every document are refused`);
  }
  if (operation.startsWith('update')) {
    const keys = Object.keys((payload ?? {}) as object);
    if (keys.length === 0 || keys.some((k) => !UPDATE_OPERATORS.has(k))) throw new UnsafeQueryError('An update must use operators such as $set or $inc');
  }
}

/** Secrets written into ordinary text (a note, a settings value): connection strings, private keys, API keys and tokens. */
const SECRET_TEXT: ReadonlyArray<{ pattern: RegExp; replace: string }> = [
  { pattern: /(:\/\/)[^\s/:@]{1,256}:[^\s/@]{1,256}@/g, replace: '$1[redacted]@' },
  { pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, replace: '[redacted]' },
  { pattern: /\b(?:sk|pk|rk)[-_][\w-]{16,}/g, replace: '[redacted]' },
  { pattern: /\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]+/g, replace: '[redacted]' },
];

const safeText = (text: string): string => {
  const masked = SECRET_TEXT.reduce((out, { pattern, replace }) => out.replaceAll(pattern, replace), text);
  return masked.length > 2000 ? `${masked.slice(0, 2000)}…` : masked;
};

/** JSON-safe copy with credential, bank and identity fields removed at any depth, and secrets masked in text. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 12) return '[nested]';
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object' && '_bsontype' in value) return (value as { toString: () => string }).toString();
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, inner] of Object.entries(value)) {
      out[key] = SENSITIVE_FIELD_PATTERN.test(key) || isSensitiveField(key) ? '[redacted]' : redact(inner, depth + 1);
    }
    return out;
  }
  return typeof value === 'string' ? safeText(value) : value;
}

/** Applies a simple update ($set/$unset/$inc) to a copy, for the approval's before/after preview. */
export function previewUpdate(doc: Record<string, unknown>, update: Record<string, unknown>): Record<string, unknown> | null {
  const supported = new Set(['$set', '$unset', '$inc']);
  if (Object.keys(update).some((k) => !supported.has(k))) return null;
  const out = structuredClone(doc);
  const setPath = (path: string, fn: (prev: unknown) => unknown, del = false) => {
    const parts = path.split('.');
    let node = out as Record<string, unknown>;
    for (const part of parts.slice(0, -1)) {
      if (!node[part] || typeof node[part] !== 'object') node[part] = {};
      node = node[part] as Record<string, unknown>;
    }
    const last = parts.at(-1) ?? path;
    if (del) delete node[last];
    else node[last] = fn(node[last]);
  };
  for (const [path, value] of Object.entries((update.$set ?? {}) as object)) setPath(path, () => value);
  for (const path of Object.keys((update.$unset ?? {}) as object)) setPath(path, () => undefined, true);
  for (const [path, by] of Object.entries((update.$inc ?? {}) as object)) setPath(path, (prev) => (Number(prev) || 0) + Number(by));
  return out;
}

export function typeName(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (value instanceof Date) return 'date';
  if (typeof value === 'object' && '_bsontype' in value) return String((value as { _bsontype: string })._bsontype);
  return typeof value;
}

/** Field paths and BSON types seen in a sample, for the collection schema document. */
export function describeShape(samples: Record<string, unknown>[], maxFields = 80): Array<{ path: string; types: string[] }> {
  const fields = new Map<string, Set<string>>();
  const visit = (value: unknown, path: string, depth: number) => {
    if (depth > 3 || fields.size >= maxFields) return;
    const type = typeName(value);
    if (path) {
      if (!fields.has(path)) fields.set(path, new Set());
      fields.get(path)?.add(type);
    }
    if (type === 'object') for (const [k, v] of Object.entries(value as object)) visit(v, path ? `${path}.${k}` : k, depth + 1);
  };
  for (const sample of samples) visit(sample, '', 0);
  return [...fields.entries()].map(([path, types]) => ({ path, types: [...types] }));
}
