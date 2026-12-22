import type { SearchRow } from '../globalSearch.types';

/** A row field as trimmed text, '' when it is missing or not text/number. */
export const str = (value: unknown): string => {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
};

export const clip = (text: string, max = 90): string => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** First non-empty text among the fields, or null. */
export const pick = (row: SearchRow, ...fields: string[]): string | null => {
  for (const field of fields) {
    const text = str(row[field]);
    if (text) return text;
  }
  return null;
};

/** The non-empty parts joined with a middle dot, or null when none. */
export const line = (...parts: unknown[]): string | null => {
  const text = parts.map(str).filter(Boolean).join(' · ');
  return text || null;
};

/** An id as one safe path segment. */
export const seg = (id: unknown): string => encodeURIComponent(str(id));

/** The day of an ISO timestamp (2026-12-22), '' when it is not one. */
export const isoDay = (value: unknown): string => {
  const text = str(value);
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : '';
};

/** A detail page of a record, or its list when the row carries no id. */
export const detail = (base: string, id: unknown, suffix = ''): string => (str(id) ? `${base}/${seg(id)}${suffix}` : base);

/** Words from an enum value: PENDING_REVIEW -> pending review. */
export const words = (value: unknown): string => str(value).toLowerCase().replace(/_/g, ' ');
