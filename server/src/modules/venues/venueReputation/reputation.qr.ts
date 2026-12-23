import { OBJECT_ID_HEX } from '@utils/regex';
import { REVIEW_QR_SOURCES, type ReviewQrSource } from './reputation.constants';

export interface ReviewLinkInput {
  /** The public Duncit base URL, from the Tech portal's domains. */
  baseUrl: string;
  venueId: string;
  source: ReviewQrSource;
  /** The table, order or pod the QR belongs to; counted, never shown to the customer. */
  refId?: string;
}

const REF = /^[A-Za-z0-9_-]{1,64}$/;

export const isReviewQrSource = (value: string): value is ReviewQrSource => (REVIEW_QR_SOURCES as readonly string[]).includes(value);

/**
 * One address for every QR, receipt link and NFC tag. The landing page offers
 * the official Google review AND Duncit feedback to everybody: the link
 * carries only where it was scanned, never a rating, so nobody is steered.
 */
export function reviewLink({ baseUrl, venueId, source, refId }: ReviewLinkInput): string {
  if (!OBJECT_ID_HEX.test(venueId)) throw new Error('A review link needs a venue id');
  if (refId !== undefined && !REF.test(refId)) throw new Error('A review link reference may hold only letters, digits, - and _');
  const query = new URLSearchParams({ src: source.toLowerCase() });
  if (refId) query.set('ref', refId);
  return `${baseUrl.replace(/\/+$/, '')}/review/${venueId}?${query.toString()}`;
}

/** Reads a scanned link's query back; an unknown source is counted as a plain venue scan. */
export function readReviewQuery(query: { src?: string; ref?: string }): { source: ReviewQrSource; refId?: string } {
  const candidate = (query.src ?? '').toUpperCase();
  const source = isReviewQrSource(candidate) ? candidate : 'VENUE';
  return REF.test(query.ref ?? '') ? { source, refId: query.ref } : { source };
}
