/** The words an HTML body carries, and words as an HTML body. */

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** A non-breaking space, spelled out so it can be seen in the code. */
export const NBSP = String.fromCodePoint(160);

/** The named entities the stored bodies use. Case matters in an entity's name. */
const ENTITIES = new Map<string, string>(
  Object.entries({
    nbsp: NBSP,
    lt: '<',
    gt: '>',
    quot: '"',
    apos: "'",
    amp: '&',
    // Written to hide a scheme ("javascript&colon;"), so a link is judged by what it means.
    colon: ':',
    Tab: '\t',
    NewLine: '\n',
    hellip: '…',
    mdash: '—',
    ndash: '–',
    lsquo: '‘',
    rsquo: '’',
    ldquo: '“',
    rdquo: '”',
    bull: '•',
    middot: '·',
    rarr: '→',
    larr: '←',
    times: '×',
    deg: '°',
    pound: '£',
    euro: '€',
    copy: '©',
    reg: '®',
    trade: '™',
  }),
);

const MAX_CODE_POINT = 0x10ffff;
// Browsers read a numeric entity with or without its semicolon, so this does too.
const ENTITY = /&(?:#(x[\da-f]+|\d+);?|([a-z]+);)/gi;

export const escapeHtml = (text: string): string =>
  text.replaceAll(/[&<>"']/g, (char) => ESCAPES[char] ?? char);

function fromCode(code: string): string {
  const value = code.toLowerCase().startsWith('x')
    ? Number.parseInt(code.slice(1), 16)
    : Number(code);
  return value <= MAX_CODE_POINT ? String.fromCodePoint(value) : '';
}

/** Entities back to characters, in one pass, so "&amp;lt;" stays the text "&lt;". */
export const decodeEntities = (text: string): string =>
  text.replaceAll(ENTITY, (entity, code: string | undefined, name: string | undefined) => {
    if (code) return fromCode(code);
    return ENTITIES.get(name ?? '') ?? entity;
  });

/** What is left once the tags are taken out; a "<" no ">" closes is kept as written. */
function withoutTags(html: string): string {
  const [head = '', ...parts] = html.split('<');
  const texts = parts.map((part) => {
    const end = part.indexOf('>');
    return end === -1 ? `<${part}` : part.slice(end + 1);
  });
  return [head, ...texts].join('');
}

/** The words an HTML body carries: blocks and line breaks as new lines, list items as "- " lines. */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  const marked = html
    .replaceAll(/<br\s*\/?>/gi, '\n')
    .replaceAll(/<li\b[^>]*>/gi, '- ')
    .replaceAll(/<\/(p|div|li|h[1-6]|blockquote|tr|ul|ol)>/gi, '\n');
  return decodeEntities(withoutTags(marked))
    .replaceAll(NBSP, ' ')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .replaceAll(/\n{3,}/g, '\n\n')
    .trim();
}

/** Plain text as a rich body: escaped, one paragraph per line. Empty text is an empty body. */
export function textToRichHtml(text: string | null | undefined): string {
  const words = (text ?? '').trim();
  if (!words) return '';
  return words
    .split(/\r?\n/)
    .map((line) => `<p>${escapeHtml(line)}</p>`)
    .join('');
}

const HAS_CONTENT = /<(?:img|hr|table)\b/i;

/** The body, or '' when it holds neither words nor a picture, a table or a rule. */
export const normalizedRichHtml = (html: string): string =>
  htmlToText(html) || HAS_CONTENT.test(html) ? html : '';
