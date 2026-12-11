/**
 * How the Publishing Guard tells that two posts carry the same thing. Pure
 * functions, kept apart so they are tested without a database.
 */

/** Captions shorter than this are too short to call alike: "See you there!" is not spam. */
export const MIN_WORDS = 6;

const URL_PATTERN = /https?:\/\/\S+/gu;
const NOT_WORD = /[^\p{L}\p{M}\p{N}\s]/gu;

/**
 * The same media, whatever order a carousel puts it in and whatever size the
 * CDN is asked for: the address without its query, each piece once. Empty
 * when there is no media.
 */
export function mediaFingerprint(media: readonly { url: string }[]): string {
  const urls = media.map((item) => item.url.trim().split(/[?#]/u)[0].toLowerCase()).filter((url) => url !== '');
  return [...new Set(urls)].sort((a, b) => a.localeCompare(b)).join('|');
}

/** The words of a caption, with links left out: a campaign swaps every link for its own, so links say nothing. */
export function captionWords(text: string): string[] {
  return text.replaceAll(URL_PATTERN, ' ').replaceAll(NOT_WORD, ' ').toLowerCase().split(/\s+/u).filter((word) => word !== '');
}

const pairsOf = (words: readonly string[]) => new Set(words.slice(1).map((word, index) => `${words[index]} ${word}`));

/**
 * How alike two captions are, 0 to 1: the share of word pairs they have in
 * common (pairs, not single words, so word order counts). 0 when either is
 * too short to judge.
 */
export function captionSimilarity(a: string, b: string): number {
  const first = captionWords(a);
  const second = captionWords(b);
  if (first.length < MIN_WORDS || second.length < MIN_WORDS) return 0;
  const left = pairsOf(first);
  const right = pairsOf(second);
  const shared = [...left].filter((pair) => right.has(pair)).length;
  return shared / (left.size + right.size - shared);
}
