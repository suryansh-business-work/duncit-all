import type { JsonSchema } from '@microservices/mcp/catalog/json-schema';

/**
 * What the model sends for a change, reduced to what the person asked for.
 *
 * Asked to "change my name", a model fills the WHOLE form it was shown: every
 * other field as an empty string, an empty list or an empty object. To the API
 * an empty value is a real one. `updateMyProfile` reads `bio: ''` as "clear my
 * bio", `profile_links: []` as "delete my links", and `phone_number: ''` as a
 * new phone number, which it refuses with "Change your phone number from
 * Contact details". The name never changed and the card said Failed.
 *
 * So an empty value is read as "not given" and left out, which every update in
 * the API treats as "keep what is there". A field the tool REQUIRES is kept
 * even when empty, so the tool's own validation still names it and the
 * person is asked for it; nothing is ever guessed. An explicit `null` is kept:
 * it is the one way to clear a field on purpose.
 */

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Empty in the sense above: '', whitespace only, [] or {}. */
export function isEmptyValue(value: unknown): boolean {
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return isPlainObject(value) && Object.keys(value).length === 0;
}

function pruneValue(value: unknown, schema: JsonSchema | undefined): unknown {
  if (Array.isArray(value)) return value.map((item) => pruneValue(item, schema?.items));
  if (!isPlainObject(value)) return value;
  return pruneObject(value, schema);
}

function pruneObject(value: Record<string, unknown>, schema: JsonSchema | undefined): Record<string, unknown> {
  const required = new Set(schema?.required ?? []);
  const kept: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(value)) {
    const pruned = pruneValue(raw, schema?.properties?.[key]);
    if (isEmptyValue(pruned) && !required.has(key)) continue;
    kept[key] = pruned;
  }
  return kept;
}

/** The arguments with every empty, not-required value left out (see above). */
export function pruneEmptyArgs(args: Record<string, unknown>, schema: JsonSchema | undefined): Record<string, unknown> {
  return pruneObject(args, schema);
}

/**
 * A model shown a parameter as "input.first_name" sometimes sends that whole
 * name as the key, which the tool refuses as an unknown parameter. Such a key
 * is put back as the object it means. Only a dotted key whose first part is a
 * parameter of the tool is read this way; anything else is left for the tool's
 * own validation to refuse.
 */
export function nestDottedArgs(args: Record<string, unknown>, schema: JsonSchema | undefined): Record<string, unknown> {
  const properties = schema?.properties ?? {};
  const nested: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    const path = key.split('.');
    const dotted = !Object.hasOwn(properties, key) && Object.hasOwn(properties, path[0]) && path.every(isSafeSegment);
    placeAt(nested, dotted ? path : [key], value);
  }
  return nested;
}

const isSafeSegment = (segment: string): boolean => segment !== '' && segment !== '__proto__';

/** Put `value` at `path`, keeping what the same object already holds there. */
function placeAt(target: Record<string, unknown>, [head, ...rest]: string[], value: unknown): void {
  const current = Object.hasOwn(target, head) ? target[head] : undefined;
  if (rest.length === 0) {
    target[head] = isPlainObject(current) && isPlainObject(value) ? { ...current, ...value } : value;
    return;
  }
  const child = isPlainObject(current) ? { ...current } : {};
  target[head] = child;
  placeAt(child, rest, value);
}

const MODEL_ONLY_LINES = /^(Nothing was saved\.|Ask the user for)/;

/**
 * A refusal as the PERSON should read it on the approval card. The pipeline's
 * message is written for the model ("Ask the user for the corrected values.
 * Never guess…"), and that line was being shown to members as it stood. Only the
 * reasons themselves are kept.
 */
export function personMessage(message: string | undefined): string {
  const lines = (message ?? '').split('\n').map((line) => line.trim());
  const reasons = lines.filter((line) => line && !MODEL_ONLY_LINES.test(line)).map((line) => line.replace(/^-\s*/, ''));
  return reasons.join(' ').trim() || (message ?? '').trim();
}
