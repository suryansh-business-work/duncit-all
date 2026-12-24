/**
 * An answer's text, read as plain text with a little markdown: paragraphs,
 * `-` / `1.` lists, `#` headings (shown bold) and **bold** / `code` spans.
 * Nothing else is interpreted (no links, no HTML), and the result is React
 * nodes, never an HTML string, so whatever a transcript or a model wrote is
 * only ever shown as text.
 */

export type InlineKind = 'text' | 'bold' | 'code';

export interface Inline {
  kind: InlineKind;
  text: string;
}

export type AnswerBlock =
  | { kind: 'p'; inline: Inline[] }
  | { kind: 'ul'; items: Inline[][] }
  | { kind: 'ol'; start: number; items: Inline[][] };

const SPANS = [
  { marker: '**', kind: 'bold' },
  { marker: '`', kind: 'code' },
] as const;

interface Span {
  start: number;
  length: number;
  kind: 'bold' | 'code';
  inner: string;
}

/** The first span that opens AND closes in `text`; an unclosed or empty marker is just text. */
function firstSpan(text: string): Span | null {
  let first: Span | null = null;
  for (const { marker, kind } of SPANS) {
    const start = text.indexOf(marker);
    const close = start === -1 ? -1 : text.indexOf(marker, start + marker.length);
    const filled = close > start + marker.length;
    if (filled && (!first || start < first.start)) {
      first = { start, length: close + marker.length - start, kind, inner: text.slice(start + marker.length, close) };
    }
  }
  return first;
}

/** One line (or paragraph) cut into text, bold and code runs. */
export function inlineOf(text: string): Inline[] {
  const runs: Inline[] = [];
  let rest = text;
  for (let span = firstSpan(rest); span; span = firstSpan(rest)) {
    if (span.start > 0) runs.push({ kind: 'text', text: rest.slice(0, span.start) });
    runs.push({ kind: span.kind, text: span.inner });
    rest = rest.slice(span.start + span.length);
  }
  if (rest) runs.push({ kind: 'text', text: rest });
  return runs;
}

/** The text after a `-`, `*` or `•` marker, or null when the line is not a bullet. */
export function bulletText(line: string): string | null {
  const isMarker = '-*•'.includes(line.charAt(0)) && line.charAt(1) === ' ';
  return isMarker ? line.slice(2).trim() : null;
}

/** The number and text of a `1.` / `1)` line (up to three digits), or null. */
export function numberedText(line: string): { n: number; text: string } | null {
  let digits = 0;
  while (digits < 4 && line.charAt(digits) >= '0' && line.charAt(digits) <= '9') digits += 1;
  const closed = digits > 0 && digits < 4 && '.)'.includes(line.charAt(digits)) && line.charAt(digits + 1) === ' ';
  return closed ? { n: Number(line.slice(0, digits)), text: line.slice(digits + 2).trim() } : null;
}

/** The words after one to six `#`, or null when the line is not a heading. */
export function headingText(line: string): string | null {
  let hashes = 0;
  while (line.charAt(hashes) === '#') hashes += 1;
  return hashes > 0 && hashes <= 6 && line.charAt(hashes) === ' ' ? line.slice(hashes + 1).trim() : null;
}

/** Reads an answer into blocks; blank lines end a paragraph, and list items of one kind that follow each other form one list. */
export function blocksOf(text: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  let paragraph: string[] = [];
  const endParagraph = () => {
    if (paragraph.length > 0) blocks.push({ kind: 'p', inline: inlineOf(paragraph.join('\n')) });
    paragraph = [];
  };
  const addItem = (kind: 'ul' | 'ol', item: string, n: number) => {
    endParagraph();
    const last = blocks.at(-1);
    if (last?.kind === kind) last.items.push(inlineOf(item));
    else blocks.push(kind === 'ul' ? { kind, items: [inlineOf(item)] } : { kind, start: n, items: [inlineOf(item)] });
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const bullet = bulletText(line);
    const numbered = numberedText(line);
    const heading = headingText(line);
    if (bullet !== null) addItem('ul', bullet, 1);
    else if (numbered) addItem('ol', numbered.text, numbered.n);
    else if (heading !== null) {
      endParagraph();
      blocks.push({ kind: 'p', inline: [{ kind: 'bold', text: heading }] });
    } else if (line) paragraph.push(line);
    else endParagraph();
  }
  endParagraph();
  return blocks;
}
