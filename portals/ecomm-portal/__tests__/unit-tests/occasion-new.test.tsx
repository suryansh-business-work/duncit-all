import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { useOccasionEditor, type OccasionRow } from '../../src/pages/occasions/useOccasionEditor';

const save = vi.fn(async (_options: { variables: { input: unknown[] } }) => ({ data: {} }));
vi.mock('@apollo/client/react', () => ({ useMutation: () => [save, { loading: false }] }));
vi.mock('../../src/components/useConfirmDelete', () => ({ useConfirmDelete: () => async () => true }));

it('puts a new occasion on top, where it wins', async () => {
  const old = { id: 'holi', slug: 'holi', label: 'Holi' } as OccasionRow;
  const { result } = renderHook(() => useOccasionEditor([old]));
  act(() => result.current.setEditing('new'));
  await act(() => result.current.submit({ id: '', slug: '', label: 'Eid' }));
  expect(save.mock.calls[0][0].variables.input).toEqual([{ slug: '', label: 'Eid', sort_order: 2 }, { slug: 'holi', label: 'Holi', sort_order: 1 }]);
  await waitFor(() => expect(result.current.editing).toBeNull());
});

it('keeps the dialog open when the save fails', async () => {
  save.mockRejectedValueOnce(new Error('offline'));
  const { result } = renderHook(() => useOccasionEditor([]));
  act(() => result.current.setEditing('new'));
  await act(() => result.current.submit({ id: '', slug: '', label: 'Eid' }));
  expect(result.current.editing).toBe('new');
});
