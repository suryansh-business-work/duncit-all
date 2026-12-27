/**
 * A short memory of finished pages. Every page is rendered as a first-time,
 * signed-out visitor, so the same address is the same HTML for everyone: one
 * render serves the next shoppers at once. A page past its freshness is still
 * sent, while a new one is made behind it, so a price or a sold-out sign is
 * never more than `KEEP_MS` old, and what is charged is always priced anew.
 */
const FRESH_MS = 20_000;
const KEEP_MS = 120_000;
/** Addresses remembered at once; the one longest unused goes first. */
const MAX_PAGES = 300;

export interface CachedPage {
  html: string;
  status: number;
  /** Rendered in full: a shell sent because the API was slow is not worth keeping. */
  rendered: boolean;
}

const pages = new Map<string, { page: CachedPage; at: number }>();
const making = new Map<string, Promise<CachedPage>>();

/** One render at a time for each address; everyone asking meanwhile shares it. */
function make(url: string, render: () => Promise<CachedPage>): Promise<CachedPage> {
  const running = making.get(url);
  if (running) return running;
  const started = render()
    .then((page) => {
      if (page.rendered && page.status === 200) {
        pages.delete(url);
        pages.set(url, { page, at: Date.now() });
        const oldest = pages.keys().next();
        if (pages.size > MAX_PAGES && !oldest.done) pages.delete(oldest.value);
      }
      return page;
    })
    .finally(() => making.delete(url));
  making.set(url, started);
  return started;
}

/** The page at `url`: remembered, remembered while a new one is made, or made now. A refresh that fails leaves the one held. */
export async function cachedPage(url: string, render: () => Promise<CachedPage>): Promise<CachedPage> {
  const held = pages.get(url);
  const age = held ? Date.now() - held.at : Number.POSITIVE_INFINITY;
  if (!held || age > KEEP_MS) return make(url, render);
  // Used now: the last to be dropped.
  pages.delete(url);
  pages.set(url, held);
  if (age > FRESH_MS) make(url, render).catch((error: unknown) => process.stderr.write(`${['page-refresh-failed', url, String(error)].join(' ')}\n`));
  return held.page;
}

/** Forgets every page (tests start clean). */
export const clearPages = () => pages.clear();
