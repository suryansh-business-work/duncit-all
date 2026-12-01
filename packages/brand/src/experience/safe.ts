import { isHexColor } from '@duncit/regex';

/**
 * The one gate every address and colour of a campaign passes before it reaches
 * the page. The server has checked them already; a page does not take that on
 * trust.
 */

const hasUnsafeCharacter = (text: string): boolean => [...text].some((char) => char <= ' ' || char === '\\');

function parse(text: string): URL | null {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

const isPublicHttps = (url: URL | null): boolean => url?.protocol === 'https:' && url.username === '' && url.password === '';

/** A link a button may carry: https, a path or an anchor of this website, mail or phone. Anything else is null. */
export function safeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const link = raw.trim();
  if (link === '' || hasUnsafeCharacter(link)) return null;
  if (link.startsWith('#')) return link;
  if (link.startsWith('/')) return link.startsWith('//') ? null : link;
  const url = parse(link);
  return isPublicHttps(url) || url?.protocol === 'mailto:' || url?.protocol === 'tel:' ? link : null;
}

/** A picture or a video: https only. */
export function safeMedia(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const link = raw.trim();
  return !hasUnsafeCharacter(link) && isPublicHttps(parse(link)) ? link : null;
}

/** `#RRGGBB`, the only colour form a campaign may hold. */
export const safeColor = (raw: unknown): string | null => (typeof raw === 'string' && raw.length === 7 && isHexColor(raw) ? raw : null);
