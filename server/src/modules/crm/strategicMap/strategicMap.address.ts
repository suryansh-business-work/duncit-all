/**
 * Addresses written in a post or a bio, read by rule: a line marked with a pin
 * or with "Venue:", "Location:", "Address:" or "Where:". Nothing is guessed and
 * no AI reads the text, so an address nobody marked is simply not found.
 *
 * Pure: no database and no network.
 */

const MARKER = /[\u{1F4CD}\u{1F4CC}]\u{FE0F}?|\b(?:venue|location|address|where)(?:\s*:|\s+[-\u2013]\s)/giu;
/** The next picture starts another fact: the ticket, the clock, the price. */
const NEXT_FACT = /\p{Extended_Pictographic}/u;
const PART = /[|\u2022\u00B7]/;
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*';
const DAY = '(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|rsday|urday)?';
const WHEN = [
  new RegExp(String.raw`\b\d{1,2}(?:st|nd|rd|th)?\s*${MONTH}\b\.?(?:\s*,?\s*\d{4})?`, 'gi'),
  new RegExp(String.raw`\b${MONTH}\s*\d{1,2}(?:st|nd|rd|th)?\b(?:\s*,?\s*\d{4})?`, 'gi'),
  new RegExp(String.raw`\b${DAY}\b`, 'gi'),
  /\b\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b/g,
  /\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/gi,
];
const LINKS = /https?:\/\/\S+|[@#][\w.]+/g;
/** What may hang on either end of a part once its spaces are single: a stray dot, colon, semicolon or dash. */
const EDGE = new Set([' ', '.', ':', ';', '-', '\u2013']);

const LENGTH = { min: 5, max: 160 } as const;

const withoutTimes = (text: string) => WHEN.reduce((left, pattern) => left.replace(pattern, ' '), text);

/** The part without those marks at its ends (a loop, because a pattern for this backtracks on long runs). */
function trimEdges(part: string): string {
  let start = 0;
  let end = part.length;
  while (start < end && EDGE.has(part[start])) start += 1;
  while (end > start && EDGE.has(part[end - 1])) end -= 1;
  return part.slice(start, end);
}

/** "Brekka ( Kisan Bazar, Gomti Nagar. Lucknow )" → "Brekka, Kisan Bazar, Gomti Nagar, Lucknow". */
function tidy(text: string): string {
  return text
    .replaceAll(/[()[\]]/g, ',')
    .replaceAll(/\.\s+/g, ', ')
    .split(',')
    .map((part) => trimEdges(part.replaceAll(/\s+/g, ' ')))
    .filter((part) => /[\p{L}\p{N}]/u.test(part))
    .join(', ');
}

function addressOf(line: string): string {
  const [fact] = line.split(NEXT_FACT);
  const parts = fact.replaceAll(LINKS, ' ').split(PART).map((part) => tidy(withoutTimes(part)));
  const address = parts.filter((part) => /\p{L}{3}/u.test(part)).join(', ');
  return address.length < LENGTH.min ? '' : address.slice(0, LENGTH.max);
}

export const plainWords = (text: string): string[] => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
export const plainText = (text: string): string => plainWords(text).join(' ');

/** Every marked address in a text, as written and without its dates, times, tags and links. */
export function addressesIn(text: string): string[] {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const found = lines.flatMap((line, index) => {
    const marked = line.split(MARKER).slice(1);
    // "Address:" alone on its line heads the one below it.
    const alone = marked.length > 0 && marked.every((part) => !part.trim());
    return (alone ? lines.slice(index + 1, index + 2) : marked).map(addressOf);
  });
  return [...new Set(found.filter(Boolean))];
}

export interface NamedVenue {
  name: string;
  city: string;
  area: string;
}

/** Words that say what a place is, not which one. */
const COMMON = new Set(
  'the a an and at of by in cafe café coffee restaurant bar pub lounge taproom brewery bistro kitchen studio club hall house hotel venue space spaces centre center banquet garden gardens'.split(' ')
);

/** The words that tell one venue from another: "Doolally Taproom - Andheri" → doolally, andheri. */
const ownWords = (venue: NamedVenue) => [...new Set(plainWords(venue.name))].filter((word) => !COMMON.has(word));

/**
 * The one known venue an address names: every word of its own name is in the
 * text, and so is its area or city. Two venues that fit equally well name
 * nobody, because picking one of them would be a guess.
 */
export function venueNamed<T extends NamedVenue>(address: string, venues: readonly T[]): T | null {
  const words = new Set(plainWords(address));
  const here = (place: string) => plainWords(place).some((word) => word.length > 2 && words.has(word));
  const fits = venues
    .map((venue) => ({ venue, own: ownWords(venue) }))
    .filter(({ venue, own }) => own.join('').length >= 4 && own.every((word) => words.has(word)) && (here(venue.area) || here(venue.city)))
    .sort((one, two) => two.own.length - one.own.length);
  const [best, second] = fits;
  return best && best.own.length !== second?.own.length ? best.venue : null;
}
