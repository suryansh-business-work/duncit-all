import { useCallback, useState } from 'react';
import {
  clearColumnVisibility,
  loadColumnVisibility,
  loadDensity,
  loadSearchSettings,
  saveColumnVisibility,
  saveDensity,
  saveSearchSettings,
  type TableDensity,
} from './persistence';
import { normaliseSearchSettings, type TableSearchSettings } from './search/searchSettings';

export interface UseTablePrefsResult {
  hiddenOverrides: Record<string, boolean>;
  toggleColumn: (field: string, currentlyHidden: boolean) => void;
  resetColumns: () => void;
  density: TableDensity;
  toggleDensity: () => void;
  search: TableSearchSettings;
  /** Change some of the search box's settings; the rest stay. Saved at once. */
  updateSearch: (patch: Partial<TableSearchSettings>) => void;
}

/** Column visibility, density and search settings, persisted per tableId in localStorage. */
export function useTablePrefs(tableId: string): UseTablePrefsResult {
  const [search, setSearch] = useState<TableSearchSettings>(() => loadSearchSettings(tableId));
  const updateSearch = useCallback(
    (patch: Partial<TableSearchSettings>) => {
      setSearch((prev) => {
        const next = normaliseSearchSettings({ ...prev, ...patch });
        saveSearchSettings(tableId, next);
        return next;
      });
    },
    [tableId],
  );

  const [hiddenOverrides, setHiddenOverrides] = useState<Record<string, boolean>>(
    () => loadColumnVisibility(tableId) ?? {},
  );
  const [density, setDensity] = useState<TableDensity>(() => loadDensity(tableId) ?? 'standard');

  const toggleColumn = useCallback(
    (field: string, currentlyHidden: boolean) => {
      setHiddenOverrides((prev) => {
        const next = { ...prev, [field]: !currentlyHidden };
        saveColumnVisibility(tableId, next);
        return next;
      });
    },
    [tableId],
  );

  const resetColumns = useCallback(() => {
    clearColumnVisibility(tableId);
    setHiddenOverrides({});
  }, [tableId]);

  const toggleDensity = useCallback(() => {
    setDensity((prev) => {
      const next: TableDensity = prev === 'compact' ? 'standard' : 'compact';
      saveDensity(tableId, next);
      return next;
    });
  }, [tableId]);

  return { hiddenOverrides, toggleColumn, resetColumns, density, toggleDensity, search, updateSearch };
}
