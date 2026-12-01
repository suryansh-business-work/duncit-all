import { fromWaFilter, isWaQuickKey, toWaFilterInput, type WaLeadFilter } from '@duncit/utils';
import { fireAndForget, logs } from '@duncit/logs';

import { readValue, removeValue, STORAGE_KEYS, writeValue } from '@/services/secure-storage';
import type { QuickKey } from './leadsView';

/** What the leads list shows, as it is kept between launches; signing out forgets it. */
export interface SavedView {
  filter: WaLeadFilter | null;
  quick: QuickKey[];
}

const SCOPE = 'crm-app/WaLeadsView';
/** The secure store holds about 2 KB a value; a longer filter is simply not kept. */
const MAX_LENGTH = 1900;

/** The filter and chips of before the app was closed; null when nothing readable was kept. */
export async function readView(): Promise<SavedView | null> {
  try {
    const raw = await readValue(STORAGE_KEYS.waLeadsView);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { filter?: WaLeadFilter | null; quick?: unknown[] };
    return {
      // Only fields and chips this build knows.
      filter: toWaFilterInput(saved.filter ? fromWaFilter(saved.filter) : null),
      quick: Array.isArray(saved.quick) ? saved.quick.filter(isWaQuickKey) : [],
    };
  } catch (error) {
    logs.crmApp.warn(SCOPE, 'read', { error });
    return null;
  }
}

export function saveView(view: SavedView): void {
  const text = JSON.stringify(view);
  const nothing = view.filter === null && view.quick.length === 0;
  const work =
    nothing || text.length > MAX_LENGTH
      ? removeValue(STORAGE_KEYS.waLeadsView)
      : writeValue(STORAGE_KEYS.waLeadsView, text);
  fireAndForget(work, logs.crmApp, SCOPE, 'save');
}
