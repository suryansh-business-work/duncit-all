import { PLACEHOLDER, isEmail, isPhoneIntl, toDigits } from '@duncit/regex';

/**
 * What an AI draft leaves for a person to fill in, such as `[event date]`. A
 * message that still has one is never sent by accident: the blanks are asked
 * for one by one first (the server refuses it too).
 */
export interface Blank {
  key: string;
  /** As it is written in the message. */
  token: string;
  /** What is missing, in the draft's own words; empty when it does not say. */
  label: string;
  /** What was already in the brackets, when that is the value itself: `[support@duncit.com]`. */
  value: string;
}

/** A message cut at its blanks: words as they are, and where each blank goes. `at` is where it starts. */
export type Part = { at: number } & ({ text: string } | { key: string });

/** The word an AI writes when it does not say what is missing. */
const UNNAMED = 'placeholder';
const PAIRS: readonly (readonly [string, string])[] = [
  ['{{', '}}'],
  ['{', '}'],
  ['[', ']'],
  ['<', '>'],
];

/** What is between the brackets; '' for `____` and `XXXX`, which have none. */
function insideOf(token: string): string {
  const pair = PAIRS.find(([open, close]) => token.startsWith(open) && token.endsWith(close));
  return pair ? token.slice(pair[0].length, -pair[1].length).replaceAll('_', ' ').trim() : '';
}

/** Brackets round a thing somebody can use as it is: an email, a link or a phone number. */
const isValue = (inside: string): boolean => isEmail(inside) || (inside.startsWith('https://') && URL.canParse(inside)) || (toDigits(inside).length * 2 > inside.length && isPhoneIntl(toDigits(inside)));

/** A message's blanks, and the message cut at them. A named blank is asked for once however often it is written. */
export function readBlanks(text: string): { blanks: Blank[]; parts: Part[] } {
  const blanks = new Map<string, Blank>();
  const parts: Part[] = [];
  let from = 0;
  for (const match of text.matchAll(new RegExp(PLACEHOLDER, 'g'))) {
    const [token] = match;
    const inside = insideOf(token);
    const named = inside !== '' && inside.toLowerCase() !== UNNAMED;
    const key = named ? token : `${token}#${match.index}`;
    const value = isValue(inside);
    if (!blanks.has(key)) blanks.set(key, { key, token, label: named && !value ? inside : '', value: value ? inside : '' });
    parts.push({ at: from, text: text.slice(from, match.index) }, { at: match.index, key });
    from = match.index + token.length;
  }
  parts.push({ at: from, text: text.slice(from) });
  return { blanks: [...blanks.values()], parts: parts.filter((part) => !('text' in part) || part.text !== '') };
}

/** The message with its blanks filled in. One with no value yet stays as it is written. */
export function fillBlanks({ blanks, parts }: ReturnType<typeof readBlanks>, values: ReadonlyMap<string, string>): string {
  const tokens = new Map(blanks.map(({ key, token }) => [key, token]));
  return parts.map((part) => ('text' in part ? part.text : values.get(part.key)?.trim() || tokens.get(part.key))).join('');
}
