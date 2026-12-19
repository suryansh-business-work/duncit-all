/**
 * Venue Smart lines decided when a page is SERVED, not when it is built.
 *
 * A build renders every Venue Smart line, each element marked with its flag
 * (`data-venue-smart="venue_smart_pos"`), and wraps a block that exists only
 * for those lines (a heading and its list) in `data-venue-smart-group`. The
 * site's HTML server keeps the live flag list and runs each marked page
 * through `venueSmartHtml` before sending it, so a flag flipped in the Tech
 * portal shows on the page within a minute, with no rebuild, and the HTML a
 * crawler reads is already final: no script toggles anything afterwards.
 *
 * Plain string work on the markup the build wrote, not a DOM parser, so the
 * self-contained server bundle stays small and a page is filtered in one pass.
 */
import { VENUE_SMART_FLAGS, venueSmartFlagReader, type VenueSmartFlagKey } from '@duncit/utils';
import type { PublicFlag } from './venue-smart';

/** The attribute that names the flag an element shows under. */
export const VENUE_SMART_ATTR = 'data-venue-smart';

/** The attribute of a "Coming soon" mark: it names the flag that ends the wait, and goes once that flag is on. */
export const VENUE_SMART_SOON_ATTR = 'data-venue-smart-soon';

/** The attribute of a block that is dropped once no Venue Smart line is left in it. */
export const VENUE_SMART_GROUP_ATTR = 'data-venue-smart-group';

/** True when a page carries a Venue Smart marker; every other page is sent untouched. */
export const hasVenueSmartMarkers = (html: string): boolean => html.includes(VENUE_SMART_ATTR);

/** Any tag: whether it closes, its name, and its attributes (quoted values may hold `<` and `>`). */
const TAG_SOURCE = String.raw`<(\/?)([a-zA-Z][\w-]*)(?![\w-])((?:[^<>"']|"[^"]*"|'[^']*')*)>`;
const LINE_FLAG = new RegExp(String.raw`\b${VENUE_SMART_ATTR}="([^"]*)"`);
const SOON_FLAG = new RegExp(String.raw`\b${VENUE_SMART_SOON_ATTR}="([^"]*)"`);
const GROUP = new RegExp(String.raw`\b${VENUE_SMART_GROUP_ATTR}(?:[\s=/]|$)`);
const ANY_LINE = `${VENUE_SMART_ATTR}="`;

const KNOWN_FLAGS: ReadonlySet<string> = new Set(Object.values(VENUE_SMART_FLAGS));

const isKnownFlag = (key: string): key is VenueSmartFlagKey => KNOWN_FLAGS.has(key);

/**
 * Where the element whose opening tag ends at `from` ends, counting nested
 * elements of the same name; null when its closing tag is missing.
 */
function elementEnd(html: string, from: number, name: string): number | null {
  const tag = new RegExp(TAG_SOURCE, 'g');
  tag.lastIndex = from;
  const wanted = name.toLowerCase();
  let depth = 1;
  for (let match = tag.exec(html); match !== null; match = tag.exec(html)) {
    const [whole, closing, tagName] = match;
    if (tagName.toLowerCase() !== wanted || whole.endsWith('/>')) continue;
    depth += closing ? -1 : 1;
    if (depth === 0) return match.index + whole.length;
  }
  return null;
}

type DropRule = (attributes: string, element: string) => boolean;

/** Removes every element `drop` picks, re-reading from where each one was. */
function removeElements(html: string, drop: DropRule): string {
  const tag = new RegExp(TAG_SOURCE, 'g');
  let out = html;
  for (let match = tag.exec(out); match !== null; match = tag.exec(out)) {
    const [open, closing, name, attributes] = match;
    if (closing || !attributes.includes(VENUE_SMART_ATTR)) continue;
    const start = match.index;
    const end = open.endsWith('/>') ? start + open.length : elementEnd(out, start + open.length, name);
    // Markup without its closing tag is not what a build writes; it is left as it is.
    if (end === null || !drop(attributes, out.slice(start, end))) continue;
    out = out.slice(0, start) + out.slice(end);
    tag.lastIndex = start;
  }
  return out;
}

/**
 * The page with each Venue Smart line whose flag is off taken out, each
 * "Coming soon" mark whose flag is on taken out, then each group left without
 * a line. A flag the list does not carry, a marker naming no Venue Smart flag,
 * and a list that was never read (null) all count as off, because every Venue
 * Smart flag ships off.
 */
export function venueSmartHtml(html: string, flags: readonly PublicFlag[] | null): string {
  if (!hasVenueSmartMarkers(html)) return html;
  const isOn = venueSmartFlagReader(flags ?? []);
  const withLines = removeElements(html, (attributes) => {
    const soon = SOON_FLAG.exec(attributes)?.[1];
    if (soon !== undefined) return isKnownFlag(soon) && isOn(soon);
    const flag = LINE_FLAG.exec(attributes)?.[1];
    return flag !== undefined && !(isKnownFlag(flag) && isOn(flag));
  });
  return removeElements(withLines, (attributes, element) => GROUP.test(attributes) && !element.includes(ANY_LINE));
}
