import * as SecureStore from 'expo-secure-store';
import { act } from '@testing-library/react-native';

import { clearAllValues, STORAGE_KEYS } from '@/services/secure-storage';
import { readView, saveView } from '../viewStorage';
import { useLeadsView } from '../viewStore';

/** The leads filter and chips across app restarts, and what is never kept. */

const store = (SecureStore as unknown as { __store: Map<string, string> }).__store;
const CITY = { field: 'city', op: 'in', value: null, values: ['Pune'] };
const FILTER = { match: 'ALL' as const, rules: [CITY], groups: [] };
const view = () => useLeadsView.getState();
const settle = () => act(async () => undefined);
/** As if the app was closed and opened again. */
const restart = () =>
  useLeadsView.setState({ filter: null, quick: [], listId: '', restored: false });

beforeEach(async () => {
  store.clear();
  restart();
  await settle();
});

describe('the saved leads view', () => {
  it('is put back after a restart, the open list is not', async () => {
    view().setFilter(FILTER);
    view().toggle('never');
    view().setListId('l1');
    await settle();
    restart();
    await act(() => view().restore());
    expect(view()).toMatchObject({ filter: FILTER, quick: ['never'], listId: '' });
  });

  it('is forgotten when it is cleared or a list is opened with all of its leads', async () => {
    view().setFilter(FILTER);
    await settle();
    expect(store.has(STORAGE_KEYS.waLeadsView)).toBe(true);
    view().openList('l1');
    await settle();
    expect(store.has(STORAGE_KEYS.waLeadsView)).toBe(false);
    view().toggle('week');
    await settle();
    view().clear();
    await settle();
    restart();
    await act(() => view().restore());
    expect(view()).toMatchObject({ filter: null, quick: [] });
  });

  it('never replaces what was chosen while it was read, and is read once', async () => {
    view().toggle('never');
    await settle();
    restart();
    const reading = view().restore();
    view().toggle('replied');
    await act(() => reading);
    expect(view().quick).toEqual(['replied']);
    store.set(STORAGE_KEYS.waLeadsView, JSON.stringify({ filter: FILTER, quick: [] }));
    await act(() => view().restore());
    expect(view().filter).toBeNull();
  });

  it('keeps only fields and chips this build knows', async () => {
    store.set(
      STORAGE_KEYS.waLeadsView,
      JSON.stringify({
        filter: { match: 'ALL', rules: [CITY, { field: 'gone', op: 'eq', value: 'x' }] },
        quick: ['week', 'gone'],
      }),
    );
    expect(await readView()).toEqual({ filter: FILTER, quick: ['week'] });
    store.set(STORAGE_KEYS.waLeadsView, JSON.stringify({ quick: 'week' }));
    expect(await readView()).toEqual({ filter: null, quick: [] });
  });

  it('starts empty when what was kept cannot be read', async () => {
    expect(await readView()).toBeNull();
    store.set(STORAGE_KEYS.waLeadsView, '{');
    expect(await readView()).toBeNull();
  });

  it('is not kept when it is longer than the secure store takes', async () => {
    saveView({ filter: FILTER, quick: [] });
    await settle();
    const values = Array.from({ length: 300 }, (_, i) => `Locality ${i}`);
    saveView({ filter: { ...FILTER, rules: [{ ...CITY, values }] }, quick: [] });
    await settle();
    expect(store.has(STORAGE_KEYS.waLeadsView)).toBe(false);
  });

  it('goes with the session at sign-out', async () => {
    view().setFilter(FILTER);
    await settle();
    await clearAllValues();
    expect(store.has(STORAGE_KEYS.waLeadsView)).toBe(false);
  });
});
