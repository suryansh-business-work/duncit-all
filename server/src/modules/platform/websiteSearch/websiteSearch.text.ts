import { escapeRegExp } from '@utils/regex';
import { cleanSearchText } from '@modules/platform/globalSearch/globalSearch.query';

/** The most words of one search that are matched; the rest add nothing but cost. */
const MAX_WORDS = 8;
export const DEFAULT_LIMIT = 6;
export const MAX_LIMIT = 48;
const SNIPPET_CHARS = 180;

/**
 * The words of a search. A search arrives from a slug address, so a dash
 * separates words as a space does; a lone letter is dropped when longer words
 * are there, because it would match nearly everything anyway.
 */
export function searchWords(raw: string): { query: string; words: string[] } {
  const query = cleanSearchText(raw);
  const all = query.toLowerCase().split(/[\s-]+/).filter(Boolean);
  const long = all.filter((word) => word.length > 1);
  const words = [...new Set(long.length > 0 ? long : all)].slice(0, MAX_WORDS);
  return { query, words };
}

export function clampLimit(raw: number | null | undefined): number {
  if (raw == null || !Number.isFinite(raw)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.trunc(raw)));
}

/** A typed word as a literal, case-blind pattern. */
export const wordRegex = (word: string): RegExp => new RegExp(escapeRegExp(word), 'i');

const ENTITIES: Record<string, string> = { '&nbsp;': ' ', '&amp;': '&', '&quot;': '"', '&#39;': "'", '&lt;': '<', '&gt;': '>' };

/** Stored rich text or markdown as one line of plain words. */
export function plainText(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/<[^<>]*>/g, ' ')
    .replace(/&(?:nbsp|amp|quot|#39|lt|gt);/g, (entity) => ENTITIES[entity])
    .replace(/[#*_`>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** The part of a text around the first word found, so a match deep in a page is shown. */
export function snippetOf(value: string | null | undefined, words: readonly string[], size = SNIPPET_CHARS): string {
  const text = plainText(value);
  if (text.length <= size) return text;
  const lower = text.toLowerCase();
  const found = words.map((word) => lower.indexOf(word)).filter((index) => index >= 0);
  const first = found.length > 0 ? Math.min(...found) : 0;
  const start = Math.max(0, Math.min(first - Math.floor(size / 3), text.length - size));
  const lead = start > 0 ? '…' : '';
  const tail = start + size < text.length ? '…' : '';
  return `${lead}${text.slice(start, start + size).trim()}${tail}`;
}
