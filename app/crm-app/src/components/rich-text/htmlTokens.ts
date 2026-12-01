/**
 * HTML as a flat list of tags and text. React Native has no DOM, and the
 * stored bodies come from several writers (the portal's editor, the assistant,
 * older app versions), so this reads what a browser would without running any
 * of it: comments, doctypes and everything inside a script-like element never
 * become tokens at all.
 */

export interface OpenTag {
  type: 'open';
  /** Lower case. */
  name: string;
  /** Lower-case names; values as written, entities still encoded. */
  attrs: readonly (readonly [string, string])[];
}

export interface CloseTag {
  type: 'close';
  name: string;
}

export interface HtmlText {
  type: 'text';
  /** As written, entities still encoded. */
  text: string;
}

export type HtmlToken = OpenTag | CloseTag | HtmlText;

/** Elements whose contents are code, styling or embedded documents, never words: dropped whole. */
const DROPPED = new Set([
  'script',
  'style',
  'iframe',
  'frameset',
  'object',
  'applet',
  'template',
  'noscript',
  'noembed',
  'noframes',
  'svg',
  'math',
  'head',
  'title',
  'textarea',
  'select',
  'xmp',
  'plaintext',
]);

/** Elements that never have a closing tag. */
export const VOID_TAGS: ReadonlySet<string> = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const isLetter = (char: string): boolean =>
  (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z');

const isSpace = (char: string): boolean => char !== '' && char.trim() === '';

/** Where the first character matching `stop` is, or the end. */
function seek(html: string, from: number, stop: (char: string) => boolean): number {
  let at = from;
  while (at < html.length && !stop(html.charAt(at))) at += 1;
  return at;
}

/** Just past the next `mark`, or the end when there is none. */
function past(html: string, mark: string, from: number): number {
  const found = html.indexOf(mark, from);
  return found === -1 ? html.length : found + mark.length;
}

/** The value after a name, quoted or bare, and where reading goes on. */
function readValue(html: string, from: number): { value: string; end: number } {
  const start = seek(html, from, (char) => !isSpace(char));
  const quote = html.charAt(start);
  if (quote === '"' || quote === "'") {
    const close = html.indexOf(quote, start + 1);
    const end = close === -1 ? html.length : close;
    return { value: html.slice(start + 1, end), end: end + 1 };
  }
  const end = seek(html, start, (char) => isSpace(char) || char === '>');
  return { value: html.slice(start, end), end };
}

/** A tag's attributes from just after its name; `end` is past its ">", or -1 when it never closes. */
function readAttributes(html: string, from: number): { attrs: [string, string][]; end: number } {
  const attrs: [string, string][] = [];
  let at = from;
  while (at < html.length) {
    at = seek(html, at, (char) => !isSpace(char) && char !== '/');
    if (html.charAt(at) === '>') return { attrs, end: at + 1 };
    if (at >= html.length) break;
    const nameEnd = seek(
      html,
      at + 1,
      (char) => isSpace(char) || char === '/' || char === '>' || char === '=',
    );
    const name = html.slice(at, nameEnd).toLowerCase();
    const equals = seek(html, nameEnd, (char) => !isSpace(char));
    if (html.charAt(equals) === '=') {
      const { value, end } = readValue(html, equals + 1);
      attrs.push([name, value]);
      at = end;
    } else {
      attrs.push([name, '']);
      at = nameEnd;
    }
  }
  return { attrs, end: -1 };
}

/** Past the element's own closing tag; everything up to it is left out. */
function skipElement(html: string, name: string, from: number): number {
  const close = new RegExp(`</${name}[^>]*>`, 'gi');
  close.lastIndex = from;
  const found = close.exec(html);
  return found ? found.index + found[0].length : html.length;
}

const isNameEnd = (char: string): boolean => isSpace(char) || char === '>' || char === '/';

/** Reads the tag opening at `at`; returns where reading goes on. */
function readOpenTag(html: string, at: number, tokens: HtmlToken[]): number {
  const nameEnd = seek(html, at + 1, isNameEnd);
  const name = html.slice(at + 1, nameEnd).toLowerCase();
  const { attrs, end } = readAttributes(html, nameEnd);
  if (end === -1) return html.length;
  if (DROPPED.has(name)) return skipElement(html, name, end);
  tokens.push({ type: 'open', name, attrs });
  return end;
}

function readCloseTag(html: string, at: number, tokens: HtmlToken[]): number {
  const nameEnd = seek(html, at + 2, isNameEnd);
  tokens.push({ type: 'close', name: html.slice(at + 2, nameEnd).toLowerCase() });
  return past(html, '>', nameEnd);
}

function pushText(tokens: HtmlToken[], text: string): void {
  const last = tokens[tokens.length - 1];
  if (last?.type === 'text') last.text += text;
  else if (text) tokens.push({ type: 'text', text });
}

/** Reads whatever the "<" at `at` starts: a tag, a comment, a doctype, or only a "<". */
function readMarkup(html: string, at: number, tokens: HtmlToken[]): number {
  const next = html.charAt(at + 1);
  if (html.startsWith('<!--', at)) return past(html, '-->', at + 4);
  if (next === '!' || next === '?') return past(html, '>', at + 2);
  if (isLetter(next)) return readOpenTag(html, at, tokens);
  if (next === '/' && isLetter(html.charAt(at + 2))) return readCloseTag(html, at, tokens);
  pushText(tokens, '&lt;');
  return at + 1;
}

export function tokenizeHtml(html: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf('<', at);
    if (open === -1) {
      pushText(tokens, html.slice(at));
      break;
    }
    if (open > at) pushText(tokens, html.slice(at, open));
    at = readMarkup(html, open, tokens);
  }
  return tokens;
}
