import { createHash } from 'node:crypto';
import { indexPrefix } from './search.config';
import type { SearchEntity } from './search.registry';

/** Lucene refuses a stored value over 32,766 bytes, so long text is kept in overlapping pieces. */
const PIECE_CHARS = 8_000;
const PIECE_OVERLAP = 200;

/**
 * Two readings of a word, both in Latin letters:
 * - `near`: accents and script folded ("योग" and "Yoga" are the same word).
 * - `sounds`: spelling folded too, the way Hindi is typed in English
 *   ("cricket"/"kriket"/"क्रिकेट", "party"/"parti"/"पार्टी").
 */
const ANALYSIS = {
  filter: {
    to_latin: { type: 'icu_transform', id: 'Any-Latin; NFD; [:Nonspacing Mark:] Remove; NFC' },
    letters_only: { type: 'pattern_replace', pattern: '[^\\p{L}\\p{N}]+', replacement: '' },
    f_sound: { type: 'pattern_replace', pattern: 'ph', replacement: 'f' },
    k_sound: { type: 'pattern_replace', pattern: 'ck|q|c(?!h)', replacement: 'k' },
    v_sound: { type: 'pattern_replace', pattern: 'w', replacement: 'v' },
    j_sound: { type: 'pattern_replace', pattern: 'z', replacement: 'j' },
    i_sound: { type: 'pattern_replace', pattern: 'ee|y$', replacement: 'i' },
    u_sound: { type: 'pattern_replace', pattern: 'oo', replacement: 'u' },
    one_letter: { type: 'pattern_replace', pattern: '(.)\\1+', replacement: '$1' },
    // Hindi writes no final "a", but the transliteration does: "dosta" is "dost".
    silent_a: { type: 'pattern_replace', pattern: '(?<=.{3})a$', replacement: '' },
  },
  analyzer: {
    near: { type: 'custom', tokenizer: 'standard', filter: ['to_latin', 'lowercase', 'letters_only'] },
    sounds: {
      type: 'custom',
      tokenizer: 'standard',
      filter: ['to_latin', 'lowercase', 'letters_only', 'f_sound', 'k_sound', 'v_sound', 'j_sound', 'i_sound', 'u_sound', 'one_letter', 'silent_a'],
    },
  },
};

/** A stored path as an index field name: a dot there would mean an object. */
export const indexField = (path: string): string => path.replaceAll('.', '__');

/** Every index field of an entity: its stored paths, then its computed ones. */
export const entityFields = (entity: SearchEntity): string[] => [...entity.fields, ...Object.keys(entity.computed ?? {})];

const NEAR_FIELDS = {
  near: { type: 'text', analyzer: 'near', norms: false },
  sounds: { type: 'text', analyzer: 'sounds', norms: false },
};

/** Settings and mapping of one entity's index. Strict: a field nobody declared is refused, not guessed. */
export function indexBody(entity: SearchEntity) {
  const text = { type: 'wildcard', doc_values: true, ...(entity.near ? { fields: NEAR_FIELDS } : {}) };
  return {
    settings: {
      // One node holds it all; a replica would only sit unassigned.
      number_of_shards: 1,
      number_of_replicas: 0,
      refresh_interval: '1s',
      ...(entity.near ? { analysis: ANALYSIS } : {}),
    },
    mappings: {
      dynamic: 'strict',
      // Records are always read from MongoDB, so the index never keeps a copy.
      _source: { enabled: false },
      properties: {
        id: { type: 'keyword' },
        created: { type: 'date' },
        ...Object.fromEntries(entityFields(entity).map((path) => [indexField(path), text])),
      },
    },
  };
}

/** Changes whenever the mapping does, which is what makes the indexer build a new version. */
export const entitySignature = (entity: SearchEntity): string =>
  createHash('sha256').update(JSON.stringify([indexBody(entity), entity.computed ?? null])).digest('hex').slice(0, 10);

const slug = (name: string): string => name.replaceAll(/(?<=[a-z\d])(?=[A-Z])/g, '-').toLowerCase();

/** The name searches use; it points at one concrete index at a time. */
export const aliasOf = (name: string): string => `${indexPrefix()}-${slug(name)}`;

export const newIndexName = (name: string, signature: string, now = Date.now()): string => `${aliasOf(name)}-v${signature}-${now}`;

/** Every scalar found at a dotted path, walking into arrays on the way. */
function valuesAt(value: unknown, parts: readonly string[]): string[] {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) return value.flatMap((item) => valuesAt(item, parts));
  if (parts.length > 0) return typeof value === 'object' ? valuesAt((value as Record<string, unknown>)[parts[0]], parts.slice(1)) : [];
  // Only stored text is searched: MongoDB's own regex never matches a number or a date either.
  return typeof value === 'string' && value !== '' ? [value] : [];
}

function pieces(text: string): string[] {
  if (text.length <= PIECE_CHARS) return [text];
  const out: string[] = [];
  for (let at = 0; at < text.length - PIECE_OVERLAP; at += PIECE_CHARS - PIECE_OVERLAP) out.push(text.slice(at, at + PIECE_CHARS));
  return out;
}

export interface StoredRecord {
  _id: unknown;
  [path: string]: unknown;
}

const createdAt = (id: unknown): Date | undefined => {
  const stamp = (id as { getTimestamp?: () => Date }).getTimestamp?.();
  return stamp instanceof Date ? stamp : undefined;
};

/** The index document of one stored record. */
export function toIndexDocument(entity: SearchEntity, record: StoredRecord): Record<string, unknown> {
  const at = (path: string) => valuesAt(record, path.split('.'));
  const out: Record<string, unknown> = { id: String(record._id), created: createdAt(record._id) };
  for (const path of entity.fields) {
    const values = at(path).flatMap(pieces);
    if (values.length > 0) out[indexField(path)] = values;
  }
  for (const [name, field] of Object.entries(entity.computed ?? {})) {
    out[name] = field.paths.map((path) => at(path)[0] ?? '').join(field.join);
  }
  return out;
}

/** What has to be read from MongoDB to index a record. */
export function indexProjection(entity: SearchEntity): Record<string, 1> {
  const paths = [...entity.fields, ...Object.values(entity.computed ?? {}).flatMap((field) => field.paths)];
  return Object.fromEntries(paths.map((path) => [path, 1 as const]));
}
