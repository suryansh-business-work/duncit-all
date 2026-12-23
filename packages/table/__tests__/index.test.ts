import { describe, expect, it } from 'vitest';
import * as api from '../src/index';

// The barrel re-exports every public symbol; importing it here executes the
// module so the entry point is covered and the surface is asserted stable.
describe('package entry point', () => {
  it('re-exports the full public API', () => {
    expect(typeof api.DuncitTable).toBe('function');
    expect(typeof api.useTableQuery).toBe('function');
    expect(typeof api.useTablePrefs).toBe('function');
    expect(typeof api.buildAgTheme).toBe('function');
    expect(typeof api.tableQueryToGql).toBe('function');
    expect(typeof api.filterChipLabel).toBe('function');
    expect(typeof api.makeApolloTableFetch).toBe('function');
    expect(typeof api.useApolloTableFetch).toBe('function');
    expect(typeof api.actionsColumn).toBe('function');
    expect(typeof api.rowMenuColumn).toBe('function');
    expect(typeof api.activeChipColumn).toBe('function');
    expect(typeof api.dateColumn).toBe('function');
    expect(typeof api.formatDateCell).toBe('function');
    expect(typeof api.entityIdColumn).toBe('function');
    expect(typeof api.clientTableFetch).toBe('function');
    expect(typeof api.fallbackT).toBe('function');
    expect(typeof api.useTranslation).toBe('function');
    expect(typeof api.isColumnFilterable).toBe('function');
    expect(typeof api.isColumnSortable).toBe('function');
    expect(typeof api.useTableChangeLogApi).toBe('function');
    expect(api.TableChangeLogProvider).toBeTruthy();
    expect(typeof api.useTableAiSearchApi).toBe('function');
    expect(api.TableAiSearchProvider).toBeTruthy();
    expect(api.SEARCH_DEBOUNCE_DEFAULT_MS).toBe(800);
    expect(api.SEARCH_DEBOUNCE_MIN_MS).toBeLessThan(api.SEARCH_DEBOUNCE_DEFAULT_MS);
    expect(api.SEARCH_DEBOUNCE_MAX_MS).toBeGreaterThan(api.SEARCH_DEBOUNCE_DEFAULT_MS);
    expect(api.EM_DASH).toBe('—');
  });
});
