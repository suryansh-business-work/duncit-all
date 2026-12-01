import { decodeEntities, NBSP } from './htmlText';
import { tokenizeHtml, VOID_TAGS, type OpenTag } from './htmlTokens';

/**
 * Rich text in and out of the app, cleaned by allow list: what the portal's
 * editor writes and the assistant may answer with (headings, lists, quotes,
 * links, pictures, tables, mentions) goes through unchanged, anything that
 * could run code does not. Used both ways: on what is loaded into the editor's
 * page and on what comes back from it.
 */

const TAGS = new Set([
  'p',
  'div',
  'span',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ins',
  's',
  'strike',
  'del',
  'sub',
  'sup',
  'small',
  'mark',
  'a',
  'img',
  'table',
  'colgroup',
  'col',
  'caption',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
]);

const ATTRS = new Set([
  'class',
  'style',
  'title',
  'dir',
  'lang',
  'align',
  'href',
  'target',
  'rel',
  'src',
  'alt',
  'width',
  'height',
  'colspan',
  'rowspan',
  'colwidth',
  'scope',
  'start',
  'type',
]);

/** The schemes the portal's editor takes in a link; an address without one is kept as written. */
const LINK_SCHEMES = new Set(['http', 'https', 'ftp', 'ftps', 'mailto', 'tel', 'sms']);
const IMAGE_SCHEMES = new Set(['http', 'https']);
/** What the person may type for a link, and what a tap opens — the portal's link dialog. */
const OPENED_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);

/** Parts of an inline style that could load something or cover the page. */
const UNSAFE_STYLE = [
  'url(',
  'expression(',
  '@import',
  'javascript:',
  'behavior',
  'binding',
  'position',
  '\\',
  '/*',
];

/** The address as a browser reads it: entities decoded, spaces and control characters gone. */
const readAddress = (value: string): string =>
  [...decodeEntities(value)].filter((char) => char > ' ' && char !== NBSP).join('');

/** What comes before an address's first ":" (lower case), or null when it names no scheme. */
function schemeOf(address: string): string | null {
  const colon = address.indexOf(':');
  if (colon < 1) return null;
  const head = address.slice(0, colon);
  return ['/', '?', '#'].some((mark) => head.includes(mark)) ? null : head.toLowerCase();
}

function allowed(value: string, schemes: ReadonlySet<string>): boolean {
  const scheme = schemeOf(readAddress(value));
  return scheme === null || schemes.has(scheme);
}

/** Whether a link is complete and of a kind the editor takes (http, https, mailto, tel). */
export function isRichTextLink(value: string): boolean {
  const address = value.trim();
  if (address !== readAddress(address)) return false;
  const scheme = schemeOf(address);
  if (!scheme || !OPENED_SCHEMES.has(scheme)) return false;
  const rest = address.slice(scheme.length + 1);
  if (!scheme.startsWith('http')) return rest.length > 0;
  return rest.startsWith('//') && rest.length > 2 && rest.charAt(2) !== '/';
}

/** An address as it can be requested: decoded, a space inside it written as %20. */
const requestable = (value: string | undefined): string =>
  decodeEntities(value ?? '')
    .trim()
    .split(' ')
    .join('%20');

/** The address a tap opens, or null for one the phone should not follow. */
export function openableHref(value: string | undefined): string | null {
  const address = requestable(value);
  return isRichTextLink(address) ? address : null;
}

/** A picture's address the phone can load, or null. */
export function imageSource(value: string | undefined): string | null {
  const address = requestable(value);
  const scheme = schemeOf(address);
  return scheme && IMAGE_SCHEMES.has(scheme) ? address : null;
}

function safeStyle(value: string): boolean {
  const style = decodeEntities(value).toLowerCase();
  return !UNSAFE_STYLE.some((part) => style.includes(part));
}

function keepsAttribute(name: string, value: string): boolean {
  if (name.startsWith('data-')) return true;
  if (!ATTRS.has(name)) return false;
  if (name === 'href') return allowed(value, LINK_SCHEMES);
  if (name === 'src') return allowed(value, IMAGE_SCHEMES);
  return name !== 'style' || safeStyle(value);
}

const quoted = (value: string): string =>
  value.split('"').join('&quot;').split('<').join('&lt;').split('>').join('&gt;');

function openTag(tag: OpenTag): string {
  const attrs = tag.attrs.filter(([name, value]) => keepsAttribute(name, value));
  // A picture without an address it may load is no picture.
  if (tag.name === 'img' && !attrs.some(([name]) => name === 'src')) return '';
  const written = attrs.map(([name, value]) => ` ${name}="${quoted(value)}"`).join('');
  return `<${tag.name}${written}>`;
}

/** The body with only allowed tags, attributes and addresses; other tags go, their words stay. */
export function sanitizeHtml(html: string | null | undefined): string {
  let out = '';
  for (const token of tokenizeHtml(html ?? '')) {
    if (token.type === 'text') out += token.text;
    else if (!TAGS.has(token.name)) continue;
    else if (token.type === 'open') out += openTag(token);
    else if (!VOID_TAGS.has(token.name)) out += `</${token.name}>`;
  }
  return out;
}
