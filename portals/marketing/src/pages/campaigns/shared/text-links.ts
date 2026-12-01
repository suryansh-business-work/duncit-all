/**
 * The addresses in a text, found the way the server finds them when it swaps
 * them for tracked ones (campaignText.ts): what is tracked is known before
 * anything is sent.
 */

const SCHEMES = ['http://', 'https://'] as const;
/** What a link at the end of a sentence is followed by, and does not hold. */
const TRAILING = new Set(['.', ',', '!', '?', ')', ']']);
const STOPS = new Set(['<', '>', '"', "'"]);

const stopsAt = (char: string): boolean => STOPS.has(char) || char.trim() === '';

/** Where the next address starts, from there on; -1 for none. */
function nextStart(text: string, from: number): number {
  const starts = SCHEMES.map((scheme) => text.indexOf(scheme, from)).filter((at) => at >= 0);
  return starts.length > 0 ? Math.min(...starts) : -1;
}

function endOf(text: string, start: number): number {
  let end = start;
  while (end < text.length && !stopsAt(text[end])) end += 1;
  while (TRAILING.has(text[end - 1])) end -= 1;
  return end;
}

/** Where the addresses of a text are: each from its first letter to just after its last. */
export function addressesIn(text: string): [start: number, end: number][] {
  const found: [number, number][] = [];
  let start = nextStart(text, 0);
  while (start >= 0) {
    const end = endOf(text, start);
    // A scheme and one letter is not an address yet.
    if (end - text.indexOf('//', start) > 3) found.push([start, end]);
    start = nextStart(text, end);
  }
  return found;
}

/** The addresses in a text, once each. */
export const linksIn = (text: string): string[] => [...new Set(addressesIn(text).map(([start, end]) => text.slice(start, end)))];
