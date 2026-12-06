/**
 * Does the name a bank holds for an account belong to the person who typed it?
 *
 * Banks write names their own way — upper case, initials, a "MR" in front, the
 * surname first — so an exact comparison would send almost every honest check
 * to an admin. This match is deliberately forgiving about form and strict about
 * substance: every word of one name must appear in the other (an
 * initial counts for a word starting with that letter), and at least one full
 * word, not just initials, must match. A mismatch is never a rejection — it only
 * means an admin decides instead of the system.
 */

/** Titles banks prefix to a name. They say nothing about whose account it is. */
const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'shri', 'sri', 'smt', 'kumari', 'km', 'master', 'mx']);

/** A name as comparable words: lower case, letters only, titles dropped. Pure. */
export function nameTokens(name: string): string[] {
  return name
    .normalize('NFKD')
    .replaceAll(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replaceAll(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 0 && !TITLES.has(word));
}

/** One word of the shorter name against the longer name's words. */
const wordFound = (word: string, others: readonly string[]): boolean =>
  word.length === 1 ? others.some((other) => other.startsWith(word)) : others.includes(word);

/** Every word of `inner` is in `outer`, and at least one of them is a whole word. */
const covered = (inner: readonly string[], outer: readonly string[]): boolean =>
  inner.every((word) => wordFound(word, outer)) && inner.some((word) => word.length > 1 && outer.includes(word));

/**
 * True when the two names plausibly name the same person. Pure. Either name may
 * be the fuller one — the bank may hold a middle name the person left out, or
 * only an initial where they typed the whole word — so both directions count.
 */
export function namesMatch(typed: string, registered: string): boolean {
  const a = nameTokens(typed);
  const b = nameTokens(registered);
  if (a.length === 0 || b.length === 0) return false;
  return covered(a, b) || covered(b, a);
}
