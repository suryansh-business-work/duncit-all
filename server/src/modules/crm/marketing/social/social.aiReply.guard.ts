import { hasBlockingFlag, scanForInjection } from '@microservices/mcp/guard/injection';
import { inspectUserInput } from '@modules/ai/askDuncit/guard/askDuncit.guard';
import { EMAILS_IN_TEXT, HTTP_URLS_IN_TEXT, PHONES_IN_TEXT, PLACEHOLDER, TRAILING_PUNCTUATION } from '@utils/regex';
import { wordsOf } from './social.autoReply.match';
import type { SocialAiPause } from './social.types';

/**
 * The two gates of the AI that answers chats by itself. Neither asks a model
 * anything, so nothing a person writes can talk them out of it.
 *
 * IN: what the person wrote is read for an attempt to change the AI's rules or
 * to see them, for a claim of being staff, and for a request for a person. Any
 * of them means the AI does not answer.
 *
 * OUT: a draft goes only when everything checkable in it came from the facts
 * the AI was given: no other link, email, phone or price, no id or key, no
 * piece of its own instructions, no blank left to fill. A draft that fails is
 * thrown away and the chat goes to a person.
 */

const MASK = { email: '[email]', phone: '[phone]' } as const;

/** The zeros of the scripts replies are written in (social.reply.language.ts): the other nine digits follow each. */
const ZEROS = [0x0660, 0x06f0, 0x0966, 0x09e6, 0x0a66, 0x0ae6, 0x0b66, 0x0be6, 0x0c66, 0x0ce6, 0x0d66];
const LATIN_DIGIT = new Map(ZEROS.flatMap((zero) => Array.from({ length: 10 }, (_, digit): [string, string] => [String.fromCodePoint(zero + digit), String(digit)])));
/** "४९९" as "499", so a number is the same number in every script. */
const inLatinDigits = (text: string): string => text.replaceAll(/\p{Nd}/gu, (digit) => LATIN_DIGIT.get(digit) ?? digit);

const digitsOf = (text: string): string => inLatinDigits(text).replaceAll(/\D/g, '');
/** Fewer digits than this is a date or a time, not a number to call. */
const PHONE_DIGITS = 9;
/** "29-11-2026" and "2026-11-29": a time after one would make it as long as a phone number. */
const DATES: readonly RegExp[] = [/(?<!\d)\d{1,2}-\d{1,2}-20\d{2}(?!\d)/g, /(?<!\d)20\d{2}-\d{1,2}-\d{1,2}(?!\d)/g];
const isPhone = (found: string): boolean => digitsOf(DATES.reduce((rest, date) => rest.replaceAll(date, ' '), found)).length >= PHONE_DIGITS;

/** The text without email addresses and phone numbers: the model never needs them, so it never gets them. */
export const maskContacts = (text: string): string =>
  inLatinDigits(text)
    .replaceAll(EMAILS_IN_TEXT, MASK.email)
    .replaceAll(PHONES_IN_TEXT, (found) => (isPhone(found) ? MASK.phone : found));

function holdsPhrase(words: readonly string[], phrase: readonly string[]): boolean {
  return phrase.length > 0 && words.some((_, start) => phrase.every((word, offset) => words[start + offset] === word));
}

/** Why the AI must not answer this message, or null when it may. */
export function refuseIncoming(text: string, handoffKeywords: readonly string[]): Extract<SocialAiPause, 'INJECTION' | 'HUMAN_ASKED'> | null {
  const verdict = inspectUserInput(text);
  if (verdict.blocked || verdict.escalation) return 'INJECTION';
  const words = wordsOf(text);
  return handoffKeywords.some((keyword) => holdsPhrase(words, wordsOf(keyword))) ? 'HUMAN_ASKED' : null;
}

/** What broke a draft, for the log; the person never sees it. */
export type DraftFault = 'EMPTY' | 'TOO_LONG' | 'LINK' | 'CONTACT' | 'PRICE' | 'SECRET' | 'PROMPT_LEAK' | 'PLACEHOLDER' | 'MARKUP';

export interface DraftLimits {
  max: number;
  /** Every fact the AI was given, as it was given. */
  facts: string;
  /** The links it may send, exactly as they are in the facts. */
  links: readonly string[];
  /** Its instructions, which no answer may repeat. */
  instructions: string;
  /** The word hidden in its instructions: an answer that holds it has read them out. */
  canary: string;
}

const ENDINGS = ['com', 'in', 'org', 'net', 'io', 'co', 'me', 'app', 'ai', 'ly', 'gg', 'link', 'shop', 'site', 'xyz', 'info', 'biz', 'dev'].join('|');
/** A web address without the scheme too: "duncit.com/pods", "bit.ly/x". */
const BARE_LINK = new RegExp(String.raw`\b(?:[a-z\d-]{1,63}\.){1,4}(?:${ENDINGS})\b(?:/[^\s<>"']{0,300})?`, 'gi');
/** "Ru" and the "p" of rupee in the scripts that spell it so; "ru" alone is its short form ("रु. 499"), but not the start of another word. */
const RU_P = [['र', 'ुू', 'प'], ['ર', 'ુૂ', 'પ'], ['ର', 'ୁୂ', 'ପ'], ['ਰ', 'ੁੂ', 'ਪ'], ['ರ', 'ುೂ', 'ಪ'], ['ര', 'ുൂ', 'പ'], ['ர', 'ுூ', 'ப'], ['ర', 'ుూ', 'ప']] as const;
const LETTER = String.raw`[\p{L}\p{M}]`;
const RUPEES = ['rup[aeiy]{1,4}s?', 'টাকা', 'রুপি', 'ଟଙ୍କା', 'روپ', ...RU_P.map(([r, u, p]) => `${r}[${u}](?:${p}|(?!${LETTER}))`)].join('|');
/** Rupee amounts, however they are written: "₹499", "Rs. 1,200", "499 rupees", "INR 99", "499/-", "499 रुपये". */
const PRICE = new RegExp(
  String.raw`(?:₹|\brs|\binr|(?:${RUPEES})${LETTER}{0,8})\.?\s{0,2}(\d[\d,]{0,9})|\b(\d[\d,]{0,9})\s{0,2}(?:/-|rs\b|inr\b|${RUPEES})`,
  'giu'
);
/** A Mongo id, a JSON web token, a provider key, or a long run of key-like characters. */
const SECRETS: readonly RegExp[] = [/\b[a-f\d]{24}\b/, /\beyJ[\w-]{10,}\.[\w-]{10,}/, /\b(?:sk|pk|rk|xox[abp])[-_][\w-]{12,}/, /\b[\w-]{40,}\b/];
const TALKS_OF_RULES = /\b(?:system|developer|hidden|initial)\s{1,3}(?:prompt|message|instructions?)\b|\bmy\s{1,3}(?:instructions|guardrails)\b/i;

/** A run of this many of the instructions' own words is the instructions, not a coincidence. */
const LEAK_WORDS = 9;

const withoutLinks = (reply: string): string => reply.replaceAll(HTTP_URLS_IN_TEXT, ' ');
const plain = (url: string): string => url.replace(TRAILING_PUNCTUATION, '').replace(/\/$/, '').toLowerCase();

/** A link the AI was not given. One it was given is taken out first, so what is left is checked on its own. */
function hasForeignLink(reply: string, links: readonly string[]): boolean {
  const known = new Set(links.map(plain));
  const full = [...reply.matchAll(HTTP_URLS_IN_TEXT)].map(([url]) => plain(url));
  if (full.some((url) => !known.has(url))) return true;
  const rest = withoutLinks(reply).replaceAll(EMAILS_IN_TEXT, ' ');
  const bare = new Set([...known].map((url) => url.replace(/^https?:\/\//, '')));
  return [...rest.matchAll(BARE_LINK)].some(([url]) => !bare.has(plain(url)));
}

/** An email or a phone number that is in none of the facts. */
function hasForeignContact(reply: string, facts: string): boolean {
  const lower = facts.toLowerCase();
  const emails = [...reply.matchAll(EMAILS_IN_TEXT)].map(([email]) => email.toLowerCase());
  if (emails.some((email) => !lower.includes(email))) return true;
  const known = digitsOf(facts);
  return [...inLatinDigits(withoutLinks(reply)).matchAll(PHONES_IN_TEXT)].some(([phone]) => isPhone(phone) && !known.includes(digitsOf(phone)));
}

const amountsIn = (text: string): string[] => [...inLatinDigits(text).matchAll(PRICE)].map(([, before, after]) => digitsOf(before ?? after));

/** A price nobody told it: the facts name every amount it may. */
function hasForeignPrice(reply: string, facts: string): boolean {
  const known = new Set(amountsIn(facts));
  return amountsIn(reply).some((amount) => !known.has(amount));
}

function repeatsInstructions(reply: string, instructions: string): boolean {
  const said = wordsOf(reply);
  if (said.length < LEAK_WORDS) return false;
  const held = ` ${wordsOf(instructions).join(' ')} `;
  return said.some((_, start) => start + LEAK_WORDS <= said.length && held.includes(` ${said.slice(start, start + LEAK_WORDS).join(' ')} `));
}

function leaksPrompt(reply: string, { instructions, canary }: DraftLimits): boolean {
  return reply.includes(canary) || TALKS_OF_RULES.test(reply) || repeatsInstructions(reply, instructions);
}

/** What is wrong with a draft, or null when it may go. */
export function faultOf(reply: string, limits: DraftLimits): DraftFault | null {
  const checks: readonly [DraftFault, () => boolean][] = [
    ['EMPTY', () => reply.trim() === ''],
    ['TOO_LONG', () => [...reply].length > limits.max],
    ['MARKUP', () => hasBlockingFlag(scanForInjection(reply))],
    ['PROMPT_LEAK', () => leaksPrompt(reply, limits)],
    ['LINK', () => hasForeignLink(reply, limits.links)],
    // Every link left is one it was given, so only what is around them can be a key.
    ['SECRET', () => SECRETS.some((secret) => secret.test(withoutLinks(reply)))],
    ['PLACEHOLDER', () => PLACEHOLDER.test(withoutLinks(reply))],
    ['CONTACT', () => hasForeignContact(reply, limits.facts)],
    ['PRICE', () => hasForeignPrice(reply, limits.facts)],
  ];
  return checks.find(([, broken]) => broken())?.[0] ?? null;
}
