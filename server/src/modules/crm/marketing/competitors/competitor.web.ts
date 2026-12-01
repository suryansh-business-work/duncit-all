import { logs } from '@observability/log';
import { decodeHtmlEntities } from '@utils/html';
import { isFetchable } from '@utils/open-graph';
import { humanFetchReason } from '@utils/outboundFetch';

/**
 * Reading a public page somebody pasted: a server-side fetch of an address
 * another person chose, so every hop of a redirect is checked against the
 * private ranges (isFetchable), the body is counted as it arrives, and there is
 * a hard timeout. A site that says no in robots.txt is not read.
 */
const USER_AGENT = 'DuncitBot/1.0 (+https://duncit.com)';
const ROBOT_NAME = 'duncitbot';
const TIMEOUT_MS = 12_000;
const MAX_HOPS = 4;
const MAX_BYTES = 1_500_000;
const ROBOTS_CACHE_MS = 60 * 60_000;

export interface PageText {
  status: number;
  url: URL;
  contentType: string;
  body: string;
}

type ByteReader = ReadableStreamDefaultReader<Uint8Array>;

/** What is left of a body, up to the cap. */
async function readRest(reader: ByteReader, decoder: TextDecoder, left: number): Promise<string> {
  if (left <= 0) return '';
  const { done, value } = await reader.read();
  if (done) return '';
  const text = decoder.decode(value, { stream: true });
  return text + (await readRest(reader, decoder, left - value.byteLength));
}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader() as ByteReader | undefined;
  if (!reader) return '';
  const text = await readRest(reader, new TextDecoder(), MAX_BYTES);
  // The rest of a longer page is dropped; a connection that is already closed has nothing to cancel.
  await reader.cancel().catch(() => false);
  return text;
}

/** Whether an address may be read; asked of every hop, since a redirect can lead to another site. */
type MayRead = (url: URL) => Promise<boolean>;

const anyPage: MayRead = () => Promise.resolve(true);

async function hop(url: URL, signal: AbortSignal, left: number, mayRead: MayRead): Promise<PageText | null> {
  if (left < 0 || !(await isFetchable(url)) || !(await mayRead(url))) return null;
  const res = await fetch(url, { signal, redirect: 'manual', headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml,application/xml,application/json' } });
  const location = res.headers.get('location');
  if (res.status >= 300 && res.status < 400 && location) {
    await res.body?.cancel();
    return hop(new URL(location, url), signal, left - 1, mayRead);
  }
  return { status: res.status, url, contentType: res.headers.get('content-type') ?? '', body: await readCapped(res) };
}

/** A public page's text, or null when it may not or could not be read. Never throws. */
export async function fetchPage(address: string | URL, mayRead: MayRead = anyPage): Promise<PageText | null> {
  if (!URL.canParse(String(address))) return null;
  const url = new URL(address);
  const abort = new AbortController();
  const timer = globalThis.setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    return await hop(url, abort.signal, MAX_HOPS, mayRead);
  } catch (error) {
    logs.server.warn('competitors', 'fetchPage', { host: url.hostname, reason: humanFetchReason(error) ?? 'timed out', error });
    return null;
  } finally {
    globalThis.clearTimeout(timer);
  }
}

interface RobotsGroup {
  agents: string[];
  rules: { allow: boolean; path: string }[];
}

/** robots.txt as groups: the agents a group names and what they may read. */
export function parseRobots(text: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;
  // Several agents in a row share the rules that follow; a rule, even an empty one, ends the row.
  let naming = false;
  for (const raw of text.split('\n').slice(0, 2000)) {
    const [field = '', ...rest] = raw.split('#')[0].split(':');
    const value = rest.join(':').trim();
    const name = field.trim().toLowerCase();
    if (name === 'user-agent') {
      if (!current || !naming) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      naming = true;
      current.agents.push(value.toLowerCase());
    } else if (name === 'allow' || name === 'disallow') {
      naming = false;
      if (current && value) current.rules.push({ allow: name === 'allow', path: value });
    }
  }
  return groups;
}

/** Whether a rule's path covers this one: a prefix, with * for anything and $ for the end. */
export function robotsMatch(rule: string, path: string): boolean {
  const toEnd = rule.endsWith('$');
  const pieces = (toEnd ? rule.slice(0, -1) : rule).split('*');
  const [first = '', ...rest] = pieces;
  if (!path.startsWith(first)) return false;
  // With $ the last piece has to be the very end, wherever it also shows up before that.
  const ending = toEnd ? rest.pop() : undefined;
  let at = first.length;
  for (const piece of rest) {
    const found = path.indexOf(piece, at);
    if (found === -1) return false;
    at = found + piece.length;
  }
  if (ending !== undefined) return path.length - ending.length >= at && path.endsWith(ending);
  return !toEnd || at === path.length;
}

/** The longest matching rule wins, and an allow beats a disallow of the same length. */
export function robotsAllow(groups: readonly RobotsGroup[], path: string): boolean {
  const mine = groups.filter((group) => group.agents.some((agent) => agent && ROBOT_NAME.includes(agent)));
  const chosen = mine.length > 0 ? mine : groups.filter((group) => group.agents.includes('*'));
  const matches = chosen.flatMap((group) => group.rules).filter((rule) => robotsMatch(rule.path, path));
  const best = [...matches].sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow))[0];
  return best?.allow ?? true;
}

const robotsCache = new Map<string, { at: number; groups: RobotsGroup[] }>();

async function robotsOf(origin: string): Promise<RobotsGroup[]> {
  const kept = robotsCache.get(origin);
  if (kept && Date.now() - kept.at < ROBOTS_CACHE_MS) return kept.groups;
  const page = await fetchPage(`${origin}/robots.txt`);
  const groups = page?.status === 200 ? parseRobots(page.body) : [];
  if (robotsCache.size > 500) robotsCache.clear();
  robotsCache.set(origin, { at: Date.now(), groups });
  return groups;
}

/** For tests: forget what robots.txt said. */
export const forgetRobots = (): void => robotsCache.clear();

/** A page read only if the robots.txt of every site on the way to it lets this bot read it. */
export async function readPolitely(address: string): Promise<{ page: PageText | null; refused: boolean }> {
  let refused = false;
  const mayRead = async (url: URL) => {
    const allowed = robotsAllow(await robotsOf(url.origin), `${url.pathname}${url.search}`);
    if (!allowed) refused = true;
    return allowed;
  };
  const page = await fetchPage(address, mayRead);
  return { page, refused };
}

const ATTRIBUTE_JSON_LD = 'application/ld+json';

interface HtmlBlock {
  head: string;
  inner: string;
  /** Where the block starts and ends in the page. */
  from: number;
  to: number;
}

/**
 * Every `<tag …>…</tag>` of a page, walked forward once. A lazy any-match over
 * a page we do not control rescans it from every opening tag (Sonar S5852); this
 * never looks back, and stops at a block that is never closed.
 */
export function blocksOf(html: string, tag: string): HtmlBlock[] {
  const open = new RegExp(String.raw`<${tag}\b`, 'gi');
  const close = new RegExp(String.raw`</${tag}\b`, 'gi');
  const blocks: HtmlBlock[] = [];
  let start = open.exec(html);
  while (start) {
    const headEnd = html.indexOf('>', start.index);
    close.lastIndex = headEnd + 1;
    const end = headEnd === -1 ? null : close.exec(html);
    if (!end) break;
    const closed = html.indexOf('>', end.index);
    const to = closed === -1 ? html.length : closed + 1;
    blocks.push({ head: html.slice(start.index, headEnd), inner: html.slice(headEnd + 1, end.index), from: start.index, to });
    open.lastIndex = to;
    start = open.exec(html);
  }
  return blocks;
}

function withoutBlocks(html: string, tag: string): string {
  let out = '';
  let at = 0;
  for (const block of blocksOf(html, tag)) {
    out += `${html.slice(at, block.from)} `;
    at = block.to;
  }
  return out + html.slice(at);
}

/** What a reader of the page sees: no scripts, styles or markup, single-spaced. */
export function readableText(html: string, limit: number): string {
  const body = ['script', 'style', 'noscript', 'svg', 'template'].reduce(withoutBlocks, html);
  return decodeHtmlEntities(body.replaceAll(/<[^<>]*>/g, ' '))
    .replaceAll(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

function nodesOf(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(nodesOf);
  if (typeof value !== 'object' || value === null) return [];
  const node = value as Record<string, unknown>;
  return [node, ...nodesOf(node['@graph'])];
}

/** Every structured-data object a page publishes about itself. */
export function jsonLd(html: string): Record<string, unknown>[] {
  const nodes: Record<string, unknown>[] = [];
  for (const block of blocksOf(html, 'script').filter(({ head }) => head.toLowerCase().includes(ATTRIBUTE_JSON_LD))) {
    try {
      nodes.push(...nodesOf(JSON.parse(block.inner)));
    } catch {
      // A block that is not valid JSON says nothing; the page's other blocks still count.
    }
  }
  return nodes;
}

/** A number, or one written in words' clothing ("1,204"); null for anything else. */
export const finite = (value: unknown): number | null => {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value.replaceAll(',', '')) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

/** A rating is never in the thousands, so a comma in one is a decimal comma. */
const ratingNumber = (value: unknown): number | null => finite(typeof value === 'string' ? value.replace(',', '.') : value);
const STARS = 5;

/** The rating a page's structured data publishes, out of 5, or nulls. */
export function ratingOf(nodes: readonly Record<string, unknown>[]): { rating: number | null; rating_count: number | null } {
  for (const node of nodes) {
    const rating = node.aggregateRating as Record<string, unknown> | undefined;
    const value = ratingNumber(rating?.ratingValue);
    const best = ratingNumber(rating?.bestRating) ?? STARS;
    if (rating && value !== null) {
      // More than the best it can be is a scale the page did not say; how many rated it still stands.
      const readable = best > 0 && value >= 0 && value <= best;
      return { rating: readable ? Math.round((value / best) * STARS * 100) / 100 : null, rating_count: finite(rating.ratingCount) ?? finite(rating.reviewCount) };
    }
  }
  return { rating: null, rating_count: null };
}

/** What a word after a number multiplies it by. */
const SCALES = new Map<string, number>([
  ['k', 1e3],
  ['thousand', 1e3],
  ['lakh', 1e5],
  ['lakhs', 1e5],
  ['m', 1e6],
  ['million', 1e6],
  ['cr', 1e7],
  ['crore', 1e7],
  ['crores', 1e7],
  ['b', 1e9],
  ['billion', 1e9],
]);

export const isScale = (word: string): boolean => SCALES.has(word.toLowerCase());

/** "12.4K", "1,204" or "3.1 million" as a number; null when the text holds none. */
export function countIn(text: string): number | null {
  const [, digits, gap = '', word = ''] = /(\d[\d,]{0,15}(?:\.\d{1,3})?)(\s?)([a-z]{0,20})/i.exec(text) ?? [];
  // "12km" or "5th" is a number of something else.
  if (!digits || (word && !gap && !isScale(word))) return null;
  return Math.round(Number(digits.replaceAll(',', '')) * (SCALES.get(word.toLowerCase()) ?? 1));
}
