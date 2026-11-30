import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { fromWaFilter, toWaFilterInput, type WaLeadFilter } from '@duncit/utils';
import { isQuickKey, quickAllowed, toggleQuick, withQuick, type LeadsScope, type QuickKey } from './leadsView';

const STORAGE_KEY = 'crm.whatsapp-leads.view';
/** The open list, in the URL so a list can be linked to. */
export const LIST_PARAM = 'list';

interface SavedView {
  filter: WaLeadFilter | null;
  quick: QuickKey[];
}
const EMPTY: SavedView = { filter: null, quick: [] };

/** The filter of this browser tab, so a refresh keeps it. Storage can be blocked; then it starts empty. */
function readSaved(): SavedView {
  try {
    const saved = JSON.parse(globalThis.sessionStorage.getItem(STORAGE_KEY) ?? '{}') as { filter?: WaLeadFilter | null; quick?: unknown[] };
    return {
      filter: toWaFilterInput(saved.filter ? fromWaFilter(saved.filter) : null),
      quick: Array.isArray(saved.quick) ? saved.quick.filter(isQuickKey) : [],
    };
  } catch {
    return EMPTY;
  }
}

function save(view: SavedView): void {
  try {
    globalThis.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(view));
  } catch {
    // A full or blocked storage only costs the filter after a refresh.
  }
}

/** Forgets the saved filter, so a list opens with all of its leads. */
export const forgetSavedView = (): void => save(EMPTY);

/** The advanced filter, quick chips and open list of the leads table. */
export function useLeadsView() {
  const [view, setView] = useState<SavedView>(readSaved);
  const [params, setParams] = useSearchParams();
  const listId = params.get(LIST_PARAM) ?? '';

  const update = useCallback((next: SavedView) => {
    save(next);
    setView(next);
  }, []);

  const setListId = useCallback(
    (id: string) => {
      setParams(
        (now) => {
          const next = new URLSearchParams(now);
          if (id) next.set(LIST_PARAM, id);
          else next.delete(LIST_PARAM);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const scope = useMemo<LeadsScope>(() => ({ advanced: withQuick(view.filter, view.quick), listId }), [view, listId]);

  return {
    filter: view.filter,
    quick: view.quick,
    listId,
    scope,
    setFilter: (next: WaLeadFilter | null) => {
      const filter = toWaFilterInput(next);
      update({ filter, quick: quickAllowed(filter) ? view.quick : [] });
    },
    toggle: (key: QuickKey) => update({ ...view, quick: toggleQuick(view.quick, key) }),
    setListId,
    clear: () => {
      update(EMPTY);
      setListId('');
    },
  };
}

export type LeadsViewState = ReturnType<typeof useLeadsView>;
