import { create } from 'zustand';
import { toWaFilterInput, type WaLeadFilter } from '@duncit/utils';

import { quickAllowed, toggleQuick, type QuickKey } from './leadsView';
import { readView, saveView } from './viewStorage';

interface ViewData {
  filter: WaLeadFilter | null;
  quick: QuickKey[];
  /** The open list, '' for none. */
  listId: string;
}

interface LeadsView extends ViewData {
  setFilter: (filter: WaLeadFilter | null) => void;
  toggle: (key: QuickKey) => void;
  setListId: (id: string) => void;
  /** A list opens with all of its leads, whatever was filtered before. */
  openList: (id: string) => void;
  clear: () => void;
  /** The saved view was read already; once is enough while the app runs. */
  restored: boolean;
  /** Puts back the filter and chips of before the app was closed. */
  restore: () => Promise<void>;
}

const EMPTY: ViewData = { filter: null, quick: [], listId: '' };

/**
 * The leads list's filter, kept while the app runs, so going to a lead and back keeps it, and
 * across restarts (`viewStorage`); an open list is not, as in the portal's saved view.
 */
export const useLeadsView = create<LeadsView>((set, get) => {
  const change = (next: Partial<ViewData>) => {
    set(next);
    const { filter, quick } = get();
    saveView({ filter, quick });
  };
  return {
    ...EMPTY,
    restored: false,
    setFilter: (next) => {
      const filter = toWaFilterInput(next);
      change({ filter, quick: quickAllowed(filter) ? get().quick : [] });
    },
    toggle: (key) => change({ quick: toggleQuick(get().quick, key) }),
    setListId: (listId) => set({ listId }),
    openList: (listId) => change({ ...EMPTY, listId }),
    clear: () => change(EMPTY),
    restore: async () => {
      if (get().restored) return;
      set({ restored: true });
      const before = get();
      const saved = await readView();
      const now = get();
      // Whatever was chosen while it was read wins.
      const untouched =
        now.filter === before.filter && now.quick === before.quick && now.listId === '';
      if (saved && untouched) set(saved);
    },
  };
});
