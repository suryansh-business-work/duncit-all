import { create } from 'zustand';
import { toWaFilterInput, type WaLeadFilter } from '@duncit/utils';

import { quickAllowed, toggleQuick, type QuickKey } from './leadsView';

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
}

const EMPTY: ViewData = { filter: null, quick: [], listId: '' };

/** The leads list's filter, kept while the app runs, so going to a lead and back keeps it. */
export const useLeadsView = create<LeadsView>((set) => ({
  ...EMPTY,
  setFilter: (next) =>
    set((now) => {
      const filter = toWaFilterInput(next);
      return { filter, quick: quickAllowed(filter) ? now.quick : [] };
    }),
  toggle: (key) => set((now) => ({ quick: toggleQuick(now.quick, key) })),
  setListId: (listId) => set({ listId }),
  openList: (listId) => set({ ...EMPTY, listId }),
  clear: () => set(EMPTY),
}));
