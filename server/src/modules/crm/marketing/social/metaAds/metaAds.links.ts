/** Finding the addresses an ad's creative holds: in its link fields, and written into its text. */

const URL_IN_TEXT = /https?:\/\/[^\s"'<>()]+/g;
const TRAILING_PUNCTUATION = '.,;:!?';

const trimmed = (url: string): string => {
  let end = url.length;
  while (end > 0 && TRAILING_PUNCTUATION.includes(url[end - 1])) end -= 1;
  return url.slice(0, end);
};

function collect(value: unknown, found: Set<string>): void {
  if (typeof value === 'string') {
    for (const url of value.match(URL_IN_TEXT) ?? []) found.add(trimmed(url));
    return;
  }
  if (typeof value !== 'object' || value === null) return;
  for (const part of Object.values(value)) collect(part, found);
}

export function linkUrlsIn(value: unknown): string[] {
  const found = new Set<string>();
  collect(value, found);
  return [...found];
}
