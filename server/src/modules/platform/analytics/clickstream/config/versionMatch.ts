/**
 * App-version patterns for APP_VERSION rules:
 *   `1.87.1264`  exactly that version
 *   `1.87.*`     every version that starts with 1.87.
 *   `>=1.87.0`, `>1.87.0`, `<=1.90`, `<1.90`   compared part by part as numbers
 * Several patterns joined by spaces must all hold: `>=1.80 <1.90`.
 */

const COMPARATORS = ['>=', '<=', '>', '<'] as const;
type Comparator = (typeof COMPARATORS)[number];

function parts(version: string): number[] {
  return version
    .trim()
    .split('.')
    .map((part) => Number.parseInt(part, 10))
    .map((part) => (Number.isFinite(part) ? part : 0));
}

/** Negative when a is older, positive when newer, 0 when the same. Missing parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const left = parts(a);
  const right = parts(b);
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

const HOLDS: Readonly<Record<Comparator, (diff: number) => boolean>> = {
  '>=': (diff) => diff >= 0,
  '<=': (diff) => diff <= 0,
  '>': (diff) => diff > 0,
  '<': (diff) => diff < 0,
};

function matchesOne(pattern: string, version: string): boolean {
  const comparator = COMPARATORS.find((candidate) => pattern.startsWith(candidate));
  if (comparator) return HOLDS[comparator](compareVersions(version, pattern.slice(comparator.length)));
  if (pattern.endsWith('*')) return version.startsWith(pattern.slice(0, -1));
  return pattern === version;
}

export function matchesVersion(pattern: string, version: string): boolean {
  if (!version) return false;
  const terms = pattern.trim().split(/\s+/).filter(Boolean);
  return terms.length > 0 && terms.every((term) => matchesOne(term, version.trim()));
}

const isNumberPart = (part: string) => part.length > 0 && part.length <= 6 && [...part].every((char) => char >= '0' && char <= '9');

function isTerm(term: string): boolean {
  const comparator = COMPARATORS.find((candidate) => term.startsWith(candidate));
  const body = comparator ? term.slice(comparator.length) : term;
  const segments = body.split('.');
  if (segments.length > 4) return false;
  const wildcard = !comparator && segments.length > 1 && segments.at(-1) === '*';
  return (wildcard ? segments.slice(0, -1) : segments).every(isNumberPart);
}

/** A pattern the matcher understands: version numbers, `.*` at the end, comparators; at most four terms. */
export function isVersionPattern(pattern: string): boolean {
  const terms = pattern.trim().split(/\s+/).filter(Boolean);
  return terms.length > 0 && terms.length <= 4 && terms.every(isTerm);
}
