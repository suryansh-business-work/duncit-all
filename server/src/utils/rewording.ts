/**
 * Change named passages of stored rich text, or change nothing at all.
 *
 * Used when a deploy corrects wording people write in a portal. Every passage
 * must be found exactly once: if somebody has edited the text since, the whole
 * rewording is refused rather than half applied. Runs of white space match any
 * other run, because the editor keeps the double spaces of a pasted document.
 */
export type Passage = readonly [current: string, replacement: string];

const asPattern = (passage: string): RegExp =>
  new RegExp(
    passage
      .trim()
      .split(/\s+/)
      .map((word) => word.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`))
      .join(String.raw`(?:\s|&nbsp;)+`),
    'g'
  );

export function rewordText(text: string, passages: readonly Passage[]): string | null {
  let next = text;
  for (const [current, replacement] of passages) {
    const pattern = asPattern(current);
    if ([...next.matchAll(pattern)].length !== 1) return null;
    // A function, so a "$&" inside the new words is never read as a pattern.
    next = next.replace(pattern, () => replacement);
  }
  return next;
}
