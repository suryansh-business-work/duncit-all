import type { TableEntityConfig } from '@utils/table-query';

/**
 * What a table's `query` can ask for, read off the table's own allowlists: an
 * unknown column is dropped by the server without a word, so an agent has to be
 * told the real ones.
 */
export function tableText(config: Pick<TableEntityConfig, 'sortFields' | 'filterFields'>, searches: string): string {
  const filters = Object.entries(config.filterFields).map(([field, { type }]) => `${field} (${type})`);
  return `Search matches ${searches}. Sort by ${Object.keys(config.sortFields).join(', ')}. Filter by ${filters.join(', ')}.`;
}
