import { escapeHtml } from '@utils/html';
import type { CampaignPerson } from '../campaignPeople';

/**
 * What an email campaign says, however it was written: MJML as typed or
 * designed, rich text from the editor, or plain text. All three become one MJML
 * document, so all three get the same header, footer, tracking and way out.
 */

export const EMAIL_BODY_MODES = ['MJML', 'RICH', 'TEXT'] as const;
export type EmailBodyMode = (typeof EMAIL_BODY_MODES)[number];

/** The tags the rich text editor writes, with the attributes each may keep. */
const RICH_TAGS: Readonly<Record<string, readonly string[]>> = {
  a: ['href'],
  b: [],
  blockquote: [],
  br: [],
  em: [],
  h1: [],
  h2: [],
  h3: [],
  h4: [],
  hr: [],
  i: [],
  img: ['src', 'alt'],
  li: [],
  ol: [],
  p: [],
  s: [],
  strong: [],
  u: [],
  ul: [],
};

/** Where a link or picture may go. A merge variable is a link once it is filled. */
const SAFE_URL = /^(https?:\/\/|mailto:|tel:|\{\{\s*\w+)/i;

const attribute = (tag: string, name: string): string | null => {
  const found = new RegExp(String.raw`\s${name}\s*=\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return found ? (found[2] ?? found[3]) : null;
};

function keepAttributes(tag: string, names: readonly string[]): string {
  const kept = names.flatMap((name) => {
    const value = attribute(tag, name);
    if (value === null) return [];
    if (name !== 'alt' && !SAFE_URL.test(value.trim())) return [];
    return [` ${name}="${value.replaceAll('"', '&quot;').replaceAll('<', '&lt;')}"`];
  });
  return kept.join('');
}

/** A whole tag, whatever its attributes' values hold. */
const TAG = /<\/?([a-z][a-z0-9]*)\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi;

/** What is between tags is text: a tag that never closes is not one. */
const asText = (between: string): string => between.replaceAll('<', '&lt;');

function keepTag(tag: string, name: string): string {
  const allowed = RICH_TAGS[name];
  if (!allowed) return '';
  return tag.startsWith('</') ? `</${name}>` : `<${name}${keepAttributes(tag, allowed)}>`;
}

/** Rich text with only what the editor can write: nothing that runs, loads or styles on its own. */
export function cleanRichText(html: string): string {
  const visible = html.replaceAll(/<!--[\s\S]*?-->/g, '').replaceAll(/<(script|style|iframe|object|embed)\b[\s\S]*?<\/\1\s*>/gi, '');
  let out = '';
  let from = 0;
  for (const match of visible.matchAll(TAG)) {
    out += asText(visible.slice(from, match.index)) + keepTag(match[0], match[1].toLowerCase());
    from = match.index + match[0].length;
  }
  return out + asText(visible.slice(from));
}

const URL_IN_TEXT = /https?:\/\/[^\s<>"']+[^\s<>"'.,!?)\]]/g;

/** Plain text as paragraphs, with its addresses made into links. */
export function textToHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => {
      const safe = escapeHtml(paragraph).replaceAll('&#39;', "'");
      const linked = safe.replaceAll(URL_IN_TEXT, (url) => `<a href="${url}">${url}</a>`);
      return `<p>${linked.replaceAll('\n', '<br>')}</p>`;
    })
    .join('');
}

const document = (inner: string): string =>
  `<mjml><mj-body><mj-section background-color="#ffffff"><mj-column><mj-text font-size="16px" line-height="24px">${inner}</mj-text></mj-column></mj-section></mj-body></mjml>`;

/** The line a mail app shows after the subject. */
function withPreheader(mjml: string, preheader: string): string {
  const line = preheader.trim();
  if (!line) return mjml;
  const preview = `<mj-preview>${escapeHtml(line)}</mj-preview>`;
  const head = /<mj-head\b[^>]*>/i.exec(mjml);
  if (head) return mjml.replace(head[0], () => `${head[0]}${preview}`);
  return mjml.replace(/<mj-body\b/i, (open) => `<mj-head>${preview}</mj-head>${open}`);
}

export interface EmailBody {
  mode: EmailBodyMode;
  body: string;
  preheader: string;
}

/** The MJML document behind a campaign's body. */
export function bodyMjml({ mode, body, preheader }: EmailBody): string {
  const mjml = {
    MJML: () => body,
    RICH: () => document(cleanRichText(body)),
    TEXT: () => document(textToHtml(body)),
  }[mode]();
  return withPreheader(mjml, preheader);
}

/** What a campaign may say about the person it is written to. */
export const PERSON_VARIABLES = ['first_name', 'last_name', 'full_name', 'city', 'state'] as const;
export type PersonVariable = (typeof PERSON_VARIABLES)[number];

export type PersonValues = Readonly<Record<PersonVariable, string>>;

export const personValues = (person: Pick<CampaignPerson, 'first_name' | 'last_name' | 'city' | 'state'>): PersonValues => ({
  first_name: person.first_name,
  last_name: person.last_name,
  full_name: [person.first_name, person.last_name].filter(Boolean).join(' '),
  city: person.city,
  state: person.state,
});

const isPersonVariable = (name: string): name is PersonVariable => PERSON_VARIABLES.some((one) => one === name);

/** {{first_name}}, or {{first_name|there}} with what to say when it is not known. */
const MERGE = /\{\{\s*(\w+)\s*(?:\|([^{}|]*))?\}\}/g;

/** Fill what is said about the person. Values are text: in HTML they are escaped. */
export function mergePerson(source: string, values: PersonValues, as: 'HTML' | 'TEXT'): string {
  return source.replaceAll(MERGE, (whole: string, name: string, fallback?: string) => {
    if (!isPersonVariable(name)) return whole;
    const value = values[name] || (fallback ?? '').trim();
    return as === 'HTML' ? escapeHtml(value) : value;
  });
}

/** The variables a text uses that nothing fills. */
export function unknownVariables(source: string, known: readonly string[]): string[] {
  const names = [...source.matchAll(MERGE)].map((match) => match[1]);
  return [...new Set(names.filter((name) => !isPersonVariable(name) && !known.includes(name)))];
}

/** Every variable a text uses, once each. */
export const variablesIn = (source: string): string[] => [...new Set([...source.matchAll(MERGE)].map((match) => match[1]))];
