import { GraphQLError } from 'graphql';
import { loadCoverage, type DownloadPlatform } from './appDownloads.coverage';
import { addDays, appZone, eachDay, type DayRange } from './appDownloads.days';
import { emptyObserved, observedFigures } from './appDownloads.observed';
import { loadStoreDays, storeFigure } from './appDownloads.store';

/**
 * One row per day, newest first, a page at a time: each store's official
 * figure for its day of that date (with its state) and Duncit's own figures
 * for the admin's day. The page's CSV export and the MCP's day-by-day answers
 * read this.
 */

export const MAX_PAGE_SIZE = 100;
const DEFAULT_PAGE_SIZE = 31;

export interface Paging {
  page: number;
  page_size: number;
}

/** A 1-based page and a size of 1-100; refuses anything else instead of guessing. */
export function paging(page?: number | null, pageSize?: number | null): Paging {
  const p = page ?? 1;
  const size = pageSize ?? DEFAULT_PAGE_SIZE;
  if (!Number.isInteger(p) || p < 1) throw new GraphQLError('page must be a whole number from 1.', { extensions: { code: 'BAD_USER_INPUT' } });
  if (!Number.isInteger(size) || size < 1 || size > MAX_PAGE_SIZE) {
    throw new GraphQLError(`page_size must be a whole number from 1 to ${MAX_PAGE_SIZE}.`, { extensions: { code: 'BAD_USER_INPUT' } });
  }
  return { page: p, page_size: size };
}

export async function downloadDays(range: DayRange, platforms: readonly DownloadPlatform[], page: Paging) {
  const zone = appZone();
  const all = eachDay(range).reverse();
  const days = all.slice((page.page - 1) * page.page_size, page.page * page.page_size);
  const base = { from: range.from, to: range.to, zone, total: all.length, ...page };
  if (days.length === 0) return { ...base, rows: [] };
  // The page's days, newest first: from the page's oldest day (or the range's start, on a short last page) to its newest.
  const oldest = addDays(range.to, 1 - page.page * page.page_size);
  const span = { from: oldest > range.from ? oldest : range.from, to: addDays(range.to, -(page.page - 1) * page.page_size) };
  const [coverage, rows, observed] = await Promise.all([
    loadCoverage(),
    loadStoreDays(platforms, span),
    observedFigures(span, platforms, zone, true),
  ]);
  const wanted = coverage.filter((cov) => platforms.includes(cov.platform));
  return {
    ...base,
    rows: days.map((day) => ({
      day,
      stores: wanted.map((cov) => storeFigure(cov, rows.get(cov.platform) ?? [], { from: day, to: day })),
      observed: observed.get(day) ?? emptyObserved(),
    })),
  };
}
