/**
 * A table's rows on their way out: as CSV or JSON, every page of them, and the
 * GET URL that returns them. Shared by the portals' DuncitTable toolbar and the
 * Duncit CRM app's lists, so both hand over the same file and the same link.
 */

/** The server table engine's page-size ceiling — the fewest requests for "all". */
const ALL_ROWS_PAGE_SIZE = 100;
/** Cells a spreadsheet would run as a formula (CSV injection). */
const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;
const UTF8_BOM = '﻿';
const TABLE_QUERY_VARIABLE = 'query';

/** Every row of a table, page by page, until the total is reached or a page comes back empty. */
export async function fetchEveryRow<T>(
  fetchPage: (page: number, pageSize: number) => Promise<{ rows: readonly T[] }>,
  total: number,
): Promise<T[]> {
  const rows: T[] = [];
  const pages = Math.ceil(total / ALL_ROWS_PAGE_SIZE);
  // One page after another: the next is only worth asking for once this one came back.
  const readFrom = async (page: number): Promise<void> => {
    if (page > pages) return;
    const result = await fetchPage(page, ALL_ROWS_PAGE_SIZE);
    if (result.rows.length === 0) return;
    rows.push(...result.rows);
    await readFrom(page + 1);
  };
  await readFrom(1);
  return rows;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  if (typeof value === 'string') return FORMULA_START.test(value) ? `'${value}` : value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value);
  return '';
}

/** One value as a CSV field: quoted when it must be, never a formula. */
export function csvField(value: unknown): string {
  const text = cellText(value);
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Headers and rows of values as a CSV file Excel opens in the right encoding. */
export function csvText(headers: readonly string[], rows: ReadonlyArray<readonly unknown[]>): string {
  const lines = [headers, ...rows].map((cells) => cells.map(csvField).join(','));
  return UTF8_BOM + lines.join('\r\n');
}

/** The rows as the server returned them; `__typename` is client bookkeeping, not data. */
export function rowsToJson<T>(rows: readonly T[]): string {
  return JSON.stringify(rows, (key, value: unknown) => (key === '__typename' ? undefined : value), 2);
}

const isEmpty = (value: unknown) => value === null || value === undefined || value === '';

function setParam(url: URL, name: string, value: unknown): void {
  if (isEmpty(value) || (Array.isArray(value) && value.length === 0)) return;
  url.searchParams.set(name, typeof value === 'string' ? value : JSON.stringify(value));
}

/**
 * The GET URL for one table query — the server's `/table-api/<resultKey>`
 * contract (server/src/modules/platform/tableApi/tableApi.request.ts).
 *
 * The shared `query` variable (TableQueryInput) is spread into readable
 * `page` / `page_size` / `search` / `sort_by` / `sort_dir` / `filters` params;
 * any other variable keeps its own name. Empty values are left off.
 */
export function tableApiUrl(
  baseUrl: string,
  resultKey: string,
  variables: Record<string, unknown>,
  token: string,
): string {
  const url = new URL(`${baseUrl}/${resultKey}`);
  url.searchParams.set('token', token);
  for (const [name, value] of Object.entries(variables)) {
    if (name === TABLE_QUERY_VARIABLE && typeof value === 'object' && value !== null) {
      for (const [field, inner] of Object.entries(value)) setParam(url, field, inner);
    } else {
      setParam(url, name, value);
    }
  }
  return url.toString();
}
