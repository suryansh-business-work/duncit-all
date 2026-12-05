import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BREAKDOWN_COPY, COLUMN_COPY, KPI_COPY, LEADERBOARD_COPY, TREND_COPY } from '../../../src/pages/entity-analytics/copy';
import { ANALYTICS_PAGES } from '../../../src/pages/entity-analytics/pages';
import { APP_INSIGHTS_TABS } from '../../../src/pages/app-insights/tabs';
import { GOOGLE_ANALYTICS_PAGE } from '../../../src/pages/google-analytics/insights/page';
import { ANALYTICS_CONSOLE_CATALOGUE, flattenCatalogue } from '@duncit/app-settings';

// Checked against everything the console ships (main.tsx mounts this catalogue):
// App Downloads keeps its words in a bundle of its own, beside ANALYTICS_BUNDLE.
const COPY = flattenCatalogue(ANALYTICS_CONSOLE_CATALOGUE);

/**
 * The server sends keys and this console holds the words, in two packages that
 * nothing else joins. A key the server gains without words reaches staff as
 * `raw_snake_case` on a tile, so the server's own source is the list checked here.
 */
const LOADERS = join(dirname(fileURLToPath(import.meta.url)), '../../../../../server/src/modules/platform/analytics/entity');
const SOURCE = readdirSync(LOADERS)
  .filter((file) => file.endsWith('.ts'))
  .map((file) => readFileSync(join(LOADERS, file), 'utf8'))
  .join('\n');

const keysOf = (pattern: RegExp) => [...new Set([...SOURCE.matchAll(pattern)].map((match) => match[1]))].sort((a, b) => a.localeCompare(b));

const KPIS = keysOf(/\bkpi\(\s*'([a-z0-9_]+)'/g);
const TRENDS = keysOf(/\btrend\(\s*'([a-z0-9_]+)'/g);
const BREAKDOWNS = keysOf(/\bbreakdown\(\s*'([a-z0-9_]+)'/g);
const COLUMNS = keysOf(/\{ key: '([a-z0-9_]+)', format: '[A-Z]+' \}/g);
const LEADERBOARDS = keysOf(/\bkey: '([a-z0-9_]+)',\s*columns:/g);

const unworded = (keys: readonly string[], words: (key: string) => string[] | undefined) =>
  keys.filter((key) => {
    const named = words(key);
    return !named || named.some((translation) => !COPY[translation]);
  });

describe('every key the server sends has words in this console', () => {
  it('reads the server source it is meant to', () => {
    expect(KPIS.length).toBeGreaterThan(300);
    expect(TRENDS.length).toBeGreaterThan(60);
    expect(BREAKDOWNS.length).toBeGreaterThan(120);
    expect(COLUMNS.length).toBeGreaterThan(80);
    expect(LEADERBOARDS.length).toBeGreaterThan(25);
  });

  it('names and explains every tile', () => {
    expect(unworded(KPIS, (key) => KPI_COPY[key] && [KPI_COPY[key].title, KPI_COPY[key].hint])).toEqual([]);
  });

  it('names and explains every trend', () => {
    expect(unworded(TRENDS, (key) => TREND_COPY[key] && [TREND_COPY[key].title, TREND_COPY[key].hint])).toEqual([]);
  });

  it('names every breakdown', () => {
    expect(unworded(BREAKDOWNS, (key) => (BREAKDOWN_COPY[key] ? [BREAKDOWN_COPY[key]] : undefined))).toEqual([]);
  });

  it('names every ranking and every column in one', () => {
    expect(
      unworded(LEADERBOARDS, (key) => LEADERBOARD_COPY[key] && [LEADERBOARD_COPY[key].title, LEADERBOARD_COPY[key].hint, LEADERBOARD_COPY[key].name])
    ).toEqual([]);
    expect(unworded(COLUMNS, (key) => (COLUMN_COPY[key] ? [COLUMN_COPY[key]] : undefined))).toEqual([]);
  });

  it('titles every dashboard in words it ships', () => {
    const pages = [...ANALYTICS_PAGES, ...APP_INSIGHTS_TABS.map((tab) => tab.page), GOOGLE_ANALYTICS_PAGE];
    expect(pages.filter((page) => !COPY[page.title] || !COPY[page.subtitle]).map((page) => page.entity)).toEqual([]);
  });
});
