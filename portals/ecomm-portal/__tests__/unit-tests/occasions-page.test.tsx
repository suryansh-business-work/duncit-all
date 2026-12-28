import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import OccasionForm, { makeOccasionSchema, toOccasionValues } from '../../src/pages/occasions/occasion-form';
import OccasionsPage from '../../src/pages/occasions/OccasionsPage';
import type { OccasionRow } from '../../src/pages/occasions/useOccasionEditor';
import { renderConsole } from './harness';

const occasion = (slug: string, sort_order: number, over = {}) => ({
  slug, label: `Label ${slug}`, theme: 'DIWALI', effects_enabled: true, greeting: '', starts_at: '2026-10-20T00:00:00.000Z', ends_at: '2026-10-25T00:00:00.000Z',
  logo_url: '', favicon_url: '', background_url: '', background_color: '', announcement_text: '', is_active: true, sort_order, __typename: 'StoreOccasion', ...over,
});
const open = (rows: unknown[]) => renderConsole(<OccasionsPage />, { StorePortalOccasions: { storeOccasions: rows }, StorePortalSaveOccasions: { storeSaveOccasions: [] } });
/** What a save sent, as slug (or name for a new one) and rank. */
const sent = (variables: Record<string, unknown>) => (variables.input as { slug: string; label: string; sort_order: number }[]).map((row) => [row.slug || row.label, row.sort_order]);

describe('Occasion looks', () => {
  it('lists the winning window first and moves one by saving the whole list', async () => {
    const { asked } = open([occasion('holi', 1, { is_active: false }), occasion('diwali', 2)]);
    const rows = await screen.findAllByRole('listitem');
    expect(rows.map((row) => within(row).getByText(/^Label/).textContent)).toEqual(['Label diwali', 'Label holi']);
    expect(within(rows[1]).getByText('shell.common.inactive')).toBeTruthy();
    fireEvent.click(within(rows[1]).getByRole('button', { name: /moveUp/i }));
    await waitFor(() => expect(asked('StorePortalSaveOccasions')).toHaveLength(1));
    expect(sent(asked('StorePortalSaveOccasions')[0])).toEqual([['holi', 2], ['diwali', 1]]);
    expect((asked('StorePortalSaveOccasions')[0].input as object[])[0]).not.toHaveProperty('id');
  });

  it('edits one and leaves the others as they are', async () => {
    const { asked } = open([occasion('diwali', 2), occasion('holi', 1)]);
    fireEvent.click((await screen.findAllByRole('button', { name: 'shell.a11y.editNamed' }))[1]);
    fireEvent.change(screen.getByLabelText('ecommPortal.occasions.greeting'), { target: { value: 'Happy Holi' } });
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(asked('StorePortalSaveOccasions')).toHaveLength(1));
    expect(asked('StorePortalSaveOccasions')[0].input).toMatchObject([{ slug: 'diwali', greeting: '' }, { slug: 'holi', greeting: 'Happy Holi' }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('needs a name and dates for a new one, and previews its look on the store', async () => {
    const { asked } = open([]);
    fireEvent.click(await screen.findByRole('button', { name: 'ecommPortal.occasions.add' }));
    const preview = screen.getAllByRole('link', { name: 'ecommPortal.common.opensInNewTab', hidden: true }).at(-1);
    expect(preview?.getAttribute('href')).toMatch(/\/\?occasion=DIWALI$/);
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    expect((await screen.findAllByText('ecommPortal.form.required')).length).toBe(3);
    expect(asked('StorePortalSaveOccasions')).toEqual([]);
  });

  it('adds a new one, leaving its key to the server', async () => {
    const onSubmit = vi.fn(async (_input: Record<string, unknown>) => undefined);
    // Dates come from a picker that jsdom cannot drive, so this one starts with them, and without a key.
    const draft = { ...occasion('', 0), id: undefined, slug: undefined } as unknown as OccasionRow;
    renderConsole(<OccasionForm initial={draft} busy={false} onClose={() => undefined} onSubmit={onSubmit} />, {});
    fireEvent.click(screen.getByRole('button', { name: 'shell.common.save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({ slug: '', id: '', theme: 'DIWALI' });
  });

  it('asks before removing one, then saves the list without it', async () => {
    const { asked } = open([occasion('diwali', 2), occasion('holi', 1)]);
    const remove = async () => fireEvent.click((await screen.findAllByRole('button', { name: 'shell.a11y.deleteNamed' }))[0]);
    await remove();
    fireEvent.click(await screen.findByRole('button', { name: 'shell.common.cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(asked('StorePortalSaveOccasions')).toEqual([]);
    await remove();
    fireEvent.click(await screen.findByRole('button', { name: 'shell.common.delete' }));
    await waitFor(() => expect(asked('StorePortalSaveOccasions')).toHaveLength(1));
    expect(sent(asked('StorePortalSaveOccasions')[0])).toEqual([['holi', 1]]);
  });

  it('checks the colour and that it ends after it starts', () => {
    const schema = makeOccasionSchema((key) => key);
    const wrong = (over: object) => schema.safeParse({ ...toOccasionValues(null), label: 'L', starts_at: '2026-10-01', ends_at: '2026-10-02', ...over }).error?.issues.map((issue) => issue.path.join('.')) ?? [];
    expect(wrong({})).toEqual([]);
    expect(wrong({ background_color: '#FFF4E5' })).toEqual([]);
    expect(wrong({ background_color: 'red' })).toEqual(['background_color']);
    expect(wrong({ ends_at: '2026-09-30' })).toEqual(['ends_at']);
  });
});
