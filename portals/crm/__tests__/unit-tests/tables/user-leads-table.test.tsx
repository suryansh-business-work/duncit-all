import '../helpers/agGridEnv';
import type { ComponentProps, MutableRefObject } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { formatDateCell, type DuncitColumn } from '@duncit/table';
import LeadsTable from '@/pages/user-leads/LeadsTable';
import { buildLeadColumns } from '@/pages/user-leads/leads/leadColumns';
import type { LeadRow } from '@/pages/user-leads/waLeads.gql';
import { leadFacets, leadRow } from '../fixtures/waLeads';
import { englishT } from '../helpers/englishT';

const { grid } = vi.hoisted(() => ({ grid: { onRowClick: null as ((row: unknown) => void) | null } }));
// The real table; rowClicked cannot fire in jsdom, so the handler is kept to call directly.
vi.mock('@duncit/table', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@duncit/table')>();
  const DuncitTable = (props: ComponentProps<typeof actual.DuncitTable>) => {
    grid.onRowClick = props.onRowClick as typeof grid.onRowClick;
    return <actual.DuncitTable {...props} />;
  };
  return { ...actual, DuncitTable };
});

function renderTable(rows: LeadRow[], filtered = false) {
  const handlers = { onRowClick: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(), onSelect: vi.fn(), onQueryChange: vi.fn() };
  const fetchRows = vi.fn(async () => ({ rows, total: rows.length }));
  const refetchRef: MutableRefObject<(() => void) | null> = { current: null };
  const clearRef: MutableRefObject<(() => void) | null> = { current: null };
  render(
    <LeadsTable
      fetchRows={fetchRows}
      refetchRef={refetchRef}
      clearRef={clearRef}
      facets={leadFacets}
      filtered={filtered}
      toolbarActions={<button type="button">New</button>}
      {...handlers}
    />,
  );
  return { fetchRows, refetchRef, ...handlers };
}

beforeEach(() => {
  window.localStorage.clear();
});

describe('LeadsTable (WhatsApp leads)', () => {
  it('renders the name, the name used on WhatsApp and a WhatsApp deep link', async () => {
    renderTable([leadRow()]);
    expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
    expect(screen.getByText('on WhatsApp: asha')).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /919876543210/ });
    expect(link).toHaveAttribute('href', 'https://web.whatsapp.com/send?phone=919876543210');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('asks the server for the newest leads first, reports the query behind the table, and wires the toolbar', async () => {
    const { fetchRows, onQueryChange } = renderTable([leadRow()]);
    await screen.findByText('Asha Rao');
    expect(fetchRows).toHaveBeenCalledWith(expect.objectContaining({ search: '', page: 1, pageSize: 25, sortBy: 'imported_at', sortDir: 'desc' }));
    expect(onQueryChange).toHaveBeenLastCalledWith(expect.objectContaining({ total: 1 }));
    expect(screen.getByPlaceholderText('Search by name or phone…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument();
  });

  it('opens a lead from its row, and edits and deletes it from its buttons', async () => {
    const { onRowClick, onEdit, onDelete } = renderTable([leadRow()]);
    await screen.findByText('Asha Rao');
    grid.onRowClick?.(leadRow());
    expect(onRowClick).toHaveBeenCalledWith('l1');
    fireEvent.click(screen.getByLabelText('Edit lead'));
    fireEvent.click(screen.getByLabelText('Delete lead'));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }));
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'l1' }));
  });

  it('tells an empty table apart from one its filters emptied', async () => {
    renderTable([]);
    expect(await screen.findByText(/No WhatsApp leads yet/)).toBeInTheDocument();
  });

  it('says a filter is why nothing shows', async () => {
    renderTable([], true);
    expect(await screen.findByText(/No lead matches/)).toBeInTheDocument();
  });
});

describe('the leads columns', () => {
  const t = englishT();
  const columns = buildLeadColumns(t, { facets: leadFacets, onEdit: vi.fn(), onDelete: vi.fn() });
  const column = (field: string) => columns.find((item) => item.field === field) as DuncitColumn<LeadRow>;
  const cell = (field: string, row: LeadRow) => render(<div>{column(field).cellRenderer?.(row)}</div>).container;
  const text = (field: string, row: LeadRow) => column(field).valueGetter?.(row);

  it('has every fact a person filters by, each with the type its filter needs', () => {
    const types = Object.fromEntries(columns.map((item) => [item.field, item.type]));
    expect(types).toEqual({
      name: 'text',
      phone: 'text',
      stage: 'enum',
      city: 'text',
      area: 'text',
      country: 'enum',
      user_type: 'text',
      tags: 'text',
      source_groups: 'text',
      source_communities: 'text',
      is_duncit_user: 'boolean',
      do_not_campaign: 'boolean',
      number_status: 'enum',
      messages_sent: 'number',
      messages_received: 'number',
      group_messages: 'number',
      last_message_text: 'text',
      last_message_at: 'date',
      last_received_at: 'date',
      imported_at: 'date',
      actions: 'actions',
    });
    const country = column('country');
    expect(country.type === 'enum' && country.options).toEqual([{ value: 'IN', label: 'IN' }]);
  });

  it('offers no countries until they are read', () => {
    const country = buildLeadColumns(t, { facets: null, onEdit: vi.fn(), onDelete: vi.fn() }).find((item) => item.field === 'country');
    expect(country?.type === 'enum' && country.options).toEqual([]);
  });

  it('shows own tags before AI ones, each tag once, and counts what does not fit', () => {
    const tags = cell('tags', leadRow({ tags: ['VIP', 'Runner'], ai_tags: ['Foodie', 'vip'] }));
    expect(within(tags).getByText('VIP')).toBeInTheDocument();
    expect(within(tags).getByText('Runner')).toBeInTheDocument();
    expect(within(tags).queryByText('Foodie')).toBeNull();
    expect(within(tags).getByText('+1')).toBeInTheDocument();
    expect(text('tags', leadRow({ tags: ['VIP'], ai_tags: ['Foodie', 'vip'] }))).toBe('VIP, Foodie');
  });

  it('marks a tag AI set', () => {
    expect(within(cell('tags', leadRow({ tags: [], ai_tags: ['Foodie'] }))).getByTitle('Set by AI')).toBeInTheDocument();
  });

  it('names groups and communities, by id when WhatsApp gives no name, and dashes a lead with none', () => {
    const groups = cell('source_groups', leadRow({ source_groups: [{ jid: 'g2@g.us', name: '' }] }));
    expect(groups).toHaveTextContent('g2@g.us');
    expect(text('source_groups', leadRow({ source_groups: [{ jid: 'g2@g.us', name: '' }] }))).toBe('g2@g.us');
    expect(text('source_communities', leadRow())).toBe('Mumbai Foodies');
  });

  it('dashes a lead without groups, tags or place', () => {
    const bare = leadRow({ source_groups: [], tags: [], ai_tags: [], city: null, area: null, country: null, user_type: null, last_message_text: null });
    expect(cell('source_groups', bare)).toHaveTextContent('—');
    for (const field of ['city', 'area', 'country', 'user_type', 'last_message_text']) expect(text(field, bare)).toBe('—');
  });

  it('says a person has no name rather than leaving the cell blank', () => {
    expect(cell('name', leadRow({ name: '', push_name: null }))).toHaveTextContent('No name');
    expect(text('name', leadRow({ name: '', push_name: null }))).toBe('—');
  });

  it('uses the WhatsApp name alone when there is no other', () => {
    expect(cell('name', leadRow({ name: '', push_name: 'asha' }))).toHaveTextContent(/^asha$/);
  });

  it('does not repeat a WhatsApp name that is the same', () => {
    expect(cell('name', leadRow({ push_name: 'Asha Rao' }))).toHaveTextContent(/^Asha Rao$/);
  });

  it('says in words who is left out of campaigns and why', () => {
    expect(text('do_not_campaign', leadRow())).toBe('No');
    expect(text('do_not_campaign', leadRow({ do_not_campaign: true }))).toBe('Yes');
    expect(cell('do_not_campaign', leadRow({ opted_out_at: '2026-11-01T10:00:00.000Z' }))).toHaveTextContent('Asked to stop');
  });

  it('shows the stage, the number and the Duncit account as words', () => {
    expect(cell('stage', leadRow({ stage: 'INTERESTED' }))).toHaveTextContent('Interested');
    expect(text('stage', leadRow())).toBe('New');
    expect(text('number_status', leadRow({ number_status: 'NOT_ON_WHATSAPP' }))).toBe('Not on WhatsApp');
    expect(text('is_duncit_user', leadRow({ is_duncit_user: true }))).toBe('Yes');
    expect(text('is_duncit_user', leadRow())).toBe('No');
    expect(text('phone', leadRow())).toBe('+919876543210');
  });

  it('formats dates in the admin pattern', () => {
    expect(text('imported_at', leadRow())).toBe(formatDateCell('2026-05-02T10:20:00.000Z'));
  });
});
