import '../helpers/agGridEnv';
import { useRef } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import type { TableQueryState } from '@duncit/table';
import UsersTab from '@/pages/tools/whatsapp/browser/users/UsersTab';
import FacetPicker from '@/pages/tools/whatsapp/browser/users/FacetPicker';
import { useContactFacets } from '@/pages/tools/whatsapp/browser/useContactFacets';
import { useQuickFilters } from '@/pages/tools/whatsapp/browser/users/quickFilters';
import { useContactSelection } from '@/pages/tools/whatsapp/browser/users/useContactSelection';
import { buildContactColumns } from '@/pages/tools/whatsapp/browser/users/contactColumns';
import { DuncitCell, LastMessageCell, LeadCell, NameCell, RefChips, YesNoCell } from '@/pages/tools/whatsapp/browser/users/contactCells';
import {
  WA_ADD_CONTACTS_TO_LEADS,
  WA_CONTACT,
  WA_CONTACT_FACETS,
  WA_CONTACTS,
  type ContactRow,
} from '@/pages/tools/whatsapp/browser/browser.gql';
import { WA_LEAD_LISTS } from '@/components/wa-shared/waOps.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { englishT } from '../helpers/englishT';
import { connectedAccount, contactDetail, contactRow, facetsMock, leadList, pageMock, recordingMock, twoAccounts } from './fixtures';
import { clickRow, tick } from './gridMock';

vi.mock('@duncit/table', async (importOriginal) => {
  const { recordGrid } = await import('./gridMock');
  return recordGrid(await importOriginal<typeof import('@duncit/table')>());
});

const accounts = [connectedAccount()];

function Host({ account = '' }: Readonly<{ account?: string }>) {
  const quick = useQuickFilters(account);
  const facets = useContactFacets(account);
  const refetchRef = useRef<(() => void) | null>(null);
  return <UsersTab quick={quick} facets={facets} accounts={accounts} refetchRef={refetchRef} />;
}

const listsMock = (lists: object[] = [leadList(), leadList({ id: 'smart', name: 'New this week', kind: 'SMART' })]): MockedResponse => ({
  request: { query: WA_LEAD_LISTS },
  result: { data: { waLeadLists: lists } },
  maxUsageCount: Number.POSITIVE_INFINITY,
});
const addMock = (over: object = {}) =>
  recordingMock(WA_ADD_CONTACTS_TO_LEADS, {
    data: { waAddContactsToLeads: { __typename: 'WaAddLeadsResult', added: 1, already_leads: 0, skipped_hidden: 0, skipped_invalid: 0, ...over } },
  });

const second = contactRow({ id: 'u2', display_name: '', push_name: null, phone: '', number_hidden: true });
const renderUsers = async (mocks: MockedResponse[] = [], options: { rows?: ContactRow[]; total?: number; facets?: MockedResponse } = {}) => {
  const rows = options.rows ?? [contactRow(), second];
  const contacts = pageMock(WA_CONTACTS, 'waContacts', rows, options.total ?? rows.length);
  renderWithApollo(<Host />, [options.facets ?? facetsMock(), contacts.mock, listsMock(), ...mocks]);
  if (rows.length > 0) await screen.findByText(rows[0].display_name);
  return contacts;
};
/** The quick filter chips; the table's own headers have buttons of the same names. */
const chip = (name: string) => within(screen.getByRole('region', { name: 'Quick filters' })).getByRole('button', { name });
const filters = (input: Record<string, unknown> | undefined) => input?.filters;

beforeEach(() => {
  window.localStorage.clear();
});

describe('the people table', () => {
  it('shows names, numbers and groups, and says when WhatsApp hides a number', async () => {
    await renderUsers();
    expect(screen.getByText('WhatsApp: Ravi')).toBeInTheDocument();
    expect(screen.getByText('+919000000001')).toBeInTheDocument();
    expect(screen.getByText('No name')).toBeInTheDocument();
    expect(screen.getByText('Number hidden by WhatsApp')).toBeInTheDocument();
  });

  it('says what to do when there is nobody', async () => {
    await renderUsers([], { rows: [] });
    expect(await screen.findByText('No people here. Extract contacts, or clear the filters.')).toBeInTheDocument();
  });

  it('turns quick filters into server filters and says which are on', async () => {
    const contacts = await renderUsers();
    expect(screen.getByText('No quick filter is on.')).toBeInTheDocument();
    for (const name of ['Only with a name', 'Only with a number', 'Not yet a lead', 'Not on Duncit', 'Group admins', 'Business']) {
      fireEvent.click(chip(name));
    }
    await waitFor(() =>
      expect(filters(contacts.inputs().at(-1))).toEqual([
        { field: 'has_name', op: 'is_true', value: null, values: null },
        { field: 'number_hidden', op: 'is_false', value: null, values: null },
        { field: 'is_lead', op: 'is_false', value: null, values: null },
        { field: 'is_duncit_user', op: 'is_false', value: null, values: null },
        { field: 'admin_of', op: 'gte', value: '1', values: null },
        { field: 'is_business', op: 'is_true', value: null, values: null },
      ]),
    );
    expect(chip('Business')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/^6 filters on: Only with a name/)).toBeInTheDocument();

    fireEvent.click(chip('Business'));
    expect(chip('Business')).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() => expect(filters(contacts.inputs().at(-1))).toEqual([]));
    expect(screen.getByText('No quick filter is on.')).toBeInTheDocument();
  });

  it('limits the table to a group and a community', async () => {
    const contacts = await renderUsers();
    const pick = async (label: string, option: RegExp) => {
      fireEvent.mouseDown(screen.getByRole('combobox', { name: label }));
      fireEvent.click(await screen.findByRole('option', { name: option }));
    };
    await pick('Group', /Pune Runners/);
    await pick('Community', /Mumbai Foodies/);
    await waitFor(() => expect(contacts.inputs().at(-1)).toMatchObject({ group_jid: 'g2@g.us', community_jid: 'c1@g.us' }));
    expect(screen.getByText('2 filters on: Group: Pune Runners, Community: Mumbai Foodies')).toBeInTheDocument();
  });

  it('keeps working when the group and community filters cannot be read', async () => {
    await renderUsers([], { facets: { request: { query: WA_CONTACT_FACETS }, error: new Error('down') } });
    expect(await screen.findByText('The group and community filters could not be loaded.')).toBeInTheDocument();
  });

  it('opens one person from a row', async () => {
    await renderUsers([
      { request: { query: WA_CONTACT, variables: { id: 'u1' } }, result: { data: { waContact: contactDetail({ phone: '', is_lead: false }) } } },
    ]);
    clickRow(contactRow());
    expect(await screen.findByRole('heading', { name: 'Ravi Kumar' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close details' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Close details' })).toBeNull());
  });
});

describe('selecting people', () => {
  const addButton = () => screen.getByRole('button', { name: 'Add to leads' });

  it('cannot add until somebody is ticked', async () => {
    await renderUsers();
    expect(screen.getByText('Tick people to add them to leads.')).toBeInTheDocument();
    expect(addButton()).toBeDisabled();
    tick([contactRow()]);
    expect(screen.getByText('1 selected')).toBeInTheDocument();
    expect(addButton()).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
  });

  it('adds the ticked people with tags and a manual list, then says what happened', async () => {
    const add = addMock({ added: 1, already_leads: 2, skipped_hidden: 1 });
    const contacts = await renderUsers([add.mock]);
    tick([contactRow(), second]);
    fireEvent.click(addButton());
    const dialog = within(await screen.findByRole('dialog', { name: 'Add 2 people to leads' }));
    fireEvent.mouseDown(dialog.getByRole('combobox', { name: 'Manual list' }));
    const options = within(await screen.findByRole('listbox'));
    // Smart lists fill themselves, so nobody is put in one by hand.
    expect(options.getAllByRole('option').map((option) => option.textContent)).toEqual(['No list', 'Sunday football']);
    fireEvent.click(options.getByRole('option', { name: 'Sunday football' }));
    const tags = dialog.getByRole('combobox', { name: 'Tags' });
    fireEvent.change(tags, { target: { value: 'Mumbai' } });
    fireEvent.keyDown(tags, { key: 'Enter' });
    const before = contacts.inputs().length;
    fireEvent.click(dialog.getByTestId('wa-add-submit'));

    const result = await screen.findByTestId('wa-add-result');
    expect(within(result).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '1 new lead',
      '2 were already leads',
      '1 left out: number hidden by WhatsApp',
    ]);
    expect(add.seen).toHaveBeenCalledWith({ input: { selection: { ids: ['u1', 'u2'] }, tags: ['Mumbai'], list_id: 'list-1' } });
    expect(screen.getByRole('link', { name: 'Open WhatsApp Leads' })).toHaveAttribute('href', '/user-leads');
    await waitFor(() => expect(contacts.inputs().length).toBeGreaterThan(before));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('adds everyone the view matches, with the filters that make the view', async () => {
    const add = addMock({ added: 0, already_leads: 40 });
    await renderUsers([add.mock], { total: 480 });
    fireEvent.click(chip('Not yet a lead'));
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Group' }));
    fireEvent.click(await screen.findByRole('option', { name: /Bandra Brunch Club/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Select all 480 matching' }));
    expect(screen.getByText('All 480 matching selected')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Select all 480 matching' })).toBeNull();

    fireEvent.click(addButton());
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Add 480 people to leads' })).getByTestId('wa-add-submit'));
    expect(await screen.findByText('Nobody new was added.')).toBeInTheDocument();
    expect(add.seen).toHaveBeenCalledWith({
      input: {
        selection: {
          all_matching: true,
          query: {
            search: null,
            filters: [{ field: 'is_lead', op: 'is_false', value: null, values: null }],
            group_jid: 'g1@g.us',
            community_jid: null,
          },
        },
        tags: [],
        list_id: null,
      },
    });
  });

  it('drops "everyone" when the view changes, so nobody unseen is added', async () => {
    await renderUsers([], { total: 480 });
    fireEvent.click(await screen.findByRole('button', { name: 'Select all 480 matching' }));
    expect(addButton()).toBeEnabled();
    fireEvent.click(chip('Business'));
    await waitFor(() => expect(addButton()).toBeDisabled());
  });

  it('claims no result when the server answers without one', async () => {
    const add = recordingMock(WA_ADD_CONTACTS_TO_LEADS, { data: { waAddContactsToLeads: null } });
    await renderUsers([add.mock]);
    tick([contactRow()]);
    fireEvent.click(addButton());
    const dialog = within(await screen.findByRole('dialog', { name: 'Add 1 person to leads' }));
    fireEvent.click(dialog.getByTestId('wa-add-submit'));
    await waitFor(() => expect(add.seen).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(dialog.getByTestId('wa-add-submit')).toBeEnabled());
    expect(screen.queryByTestId('wa-add-result')).toBeNull();
    expect(dialog.queryByRole('alert')).toBeNull();
  });

  it('keeps the selection and the dialog when adding fails', async () => {
    await renderUsers([
      { request: { query: WA_ADD_CONTACTS_TO_LEADS, variables: () => true }, error: new Error('You can add up to 20,000 people at once.') },
    ]);
    tick([contactRow()]);
    fireEvent.click(addButton());
    const dialog = within(await screen.findByRole('dialog', { name: 'Add 1 person to leads' }));
    fireEvent.click(dialog.getByTestId('wa-add-submit'));
    expect(await dialog.findByText('You can add up to 20,000 people at once.')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByText('1 selected')).toBeInTheDocument();
  });
});

describe('FacetPicker', () => {
  const options = [
    { value: 'g1@g.us', label: 'Bandra Brunch Club', count: 80 },
    { value: 'g9@g.us', label: '', count: 4 },
  ];
  const renderPicker = (value: Parameters<typeof FacetPicker>[0]['value'] = null) => {
    const onChange = vi.fn();
    render(<FacetPicker label="Group" placeholder="Any group" options={options} value={value} onChange={onChange} />);
    return { onChange, box: screen.getByRole('combobox', { name: 'Group' }) };
  };
  const listed = async (box: HTMLElement) => {
    fireEvent.mouseDown(box);
    return within(await screen.findByRole('listbox')).getAllByRole('option');
  };

  it('offers a nameless group by its id, and picks it by that id', async () => {
    const { onChange, box } = renderPicker();
    const shown = await listed(box);
    expect(shown.map((option) => option.textContent)).toEqual(['Bandra Brunch Club80', 'g9@g.us4']);
    fireEvent.click(shown[1]);
    expect(onChange).toHaveBeenCalledWith({ jid: 'g9@g.us', name: 'g9@g.us' });
  });

  it('shows a chosen nameless group by its id', () => {
    expect(renderPicker({ jid: 'g9@g.us', name: '' }).box).toHaveValue('g9@g.us');
  });

  it('offers a chosen group the list is too short for, without a count', async () => {
    const { box } = renderPicker({ jid: 'g7@g.us', name: 'Pune Runners' });
    expect(box).toHaveValue('Pune Runners');
    expect((await listed(box)).map((option) => option.textContent)).toEqual(['Pune Runners', 'Bandra Brunch Club80', 'g9@g.us4']);
  });

  it('goes back to any group when it is cleared', () => {
    const { onChange, box } = renderPicker({ jid: 'g1@g.us', name: 'Bandra Brunch Club' });
    fireEvent.change(box, { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith(null);
  });
});

describe('useContactSelection', () => {
  const query = (over: Partial<TableQueryState> = {}): TableQueryState => ({
    search: '',
    page: 1,
    pageSize: 25,
    sortBy: null,
    sortDir: 'asc',
    filters: [],
    ...over,
  });
  const scope = { group_jid: null, community_jid: 'c1@g.us' };

  it('keeps "everyone" across pages, and a ticked row replaces it', () => {
    const { result } = renderHook(() => useContactSelection(scope));
    act(() => result.current.onQueryChange({ query: query(), total: 60 }));
    act(() => result.current.selectAll());
    expect(result.current).toMatchObject({ all: true, count: 60 });

    act(() => result.current.onQueryChange({ query: query({ page: 2, sortBy: 'phone' }), total: 60 }));
    expect(result.current.all).toBe(true);
    act(() => result.current.tableSelection.onChange([]));
    expect(result.current.all).toBe(true);

    act(() => result.current.tableSelection.onChange([contactRow()]));
    expect(result.current).toMatchObject({ all: false, count: 1 });
    expect(result.current.selection()).toEqual({ ids: ['u1'] });
  });

  it('is off until the table has answered', () => {
    const { result } = renderHook(() => useContactSelection(scope));
    expect(result.current).toMatchObject({ all: false, count: 0, total: 0 });
    expect(result.current.selection()).toEqual({ ids: [] });
  });

  it('clears both the ticks and "everyone"', () => {
    const { result } = renderHook(() => useContactSelection(scope));
    act(() => result.current.onQueryChange({ query: query({ search: 'ravi' }), total: 3 }));
    act(() => result.current.selectAll());
    expect(result.current.selection()).toEqual({
      all_matching: true,
      query: { search: 'ravi', filters: [], group_jid: null, community_jid: 'c1@g.us' },
    });
    const clearTicks = vi.fn();
    result.current.tableSelection.clearRef.current = clearTicks;
    act(() => result.current.clear());
    expect(clearTicks).toHaveBeenCalledTimes(1);
    expect(result.current.count).toBe(0);
  });
});

describe('the people table’s cells', () => {
  it('shows the WhatsApp and verified names only when they add something', () => {
    render(<NameCell row={contactRow({ push_name: 'Ravi Kumar', verified_name: 'Ravi Studios' })} />);
    expect(screen.getByText('Verified: Ravi Studios')).toBeInTheDocument();
    expect(screen.queryByText(/^WhatsApp:/)).toBeNull();
  });

  it('shows the first groups, marks an admin’s and counts the rest', () => {
    render(
      <RefChips
        refs={[
          { jid: 'a', name: 'Alpha', is_admin: true },
          { jid: 'b', name: '' },
          { jid: 'c', name: 'Gamma' },
          { jid: 'd', name: 'Delta' },
        ]}
      />,
    );
    expect(screen.getByTitle('Admin')).toBeInTheDocument();
    expect(screen.getByText('b')).toBeInTheDocument();
    expect(screen.queryByText('Gamma')).toBeNull();
    expect(screen.getByText('+2 more')).toBeInTheDocument();
  });

  it('shows a dash for nobody’s groups and for no message', () => {
    render(
      <>
        <RefChips refs={[]} />
        <LastMessageCell row={contactRow({ last_message_at: null })} />
      </>,
    );
    expect(screen.getAllByText('—')).toHaveLength(2);
  });

  it('shows the last message, or a dash when only its time is known', () => {
    const { rerender } = render(<LastMessageCell row={contactRow()} />);
    expect(screen.getByText('Who is coming on Sunday?')).toBeInTheDocument();
    rerender(<LastMessageCell row={contactRow({ last_message_text: null })} />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('says in words whether the person is a lead and on Duncit', () => {
    render(
      <>
        <LeadCell row={contactRow()} />
        <LeadCell row={contactRow({ is_lead: true })} />
        <DuncitCell row={contactRow()} />
        <DuncitCell row={contactRow({ is_duncit_user: true })} />
        <DuncitCell row={contactRow({ is_duncit_user: true, duncit_user: { user_id: 'u9', full_name: 'Ravi K' } })} />
        <YesNoCell yes />
        <YesNoCell yes={false} />
      </>,
    );
    for (const text of ['Not a lead', 'Lead', 'Not on Duncit', 'On Duncit', 'On Duncit as Ravi K', 'Yes', 'No']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });
});

describe('buildContactColumns', () => {
  const columns = buildContactColumns(englishT(), [{ value: 'IN', label: '', count: 4 }], twoAccounts());
  const column = (field: string) => columns.find((item) => item.field === field);

  it('names every column after the server’s own key and cannot sort by what the server cannot', () => {
    expect(columns.map((item) => item.field)).toEqual([
      'display_name', 'phone', 'country', 'groups', 'communities', 'accounts', 'is_lead', 'is_duncit_user', 'groups_count', 'admin_of',
      'messages_count', 'last_message_at', 'last_message_text', 'is_business', 'is_my_contact', 'is_blocked', 'number_hidden', 'extracted_at',
    ]);
    expect(columns.filter((item) => item.sortable === false).map((item) => item.field)).toEqual([
      'last_message_text', 'is_my_contact', 'is_blocked', 'number_hidden',
    ]);
  });

  it('names the accounts that know a person, by number once one is logged out', () => {
    const value = (phones: string[]) => column('accounts')?.valueGetter?.(contactRow({ accounts: phones }));
    expect(value(['919800000002', '919812345678'])).toBe('Meera (+919800000002), +919812345678');
    expect(value(['910000000000'])).toBe('+910000000000');
    expect(value([])).toBe('—');
  });

  it('offers the countries that exist', () => {
    expect(column('country')).toMatchObject({ type: 'enum', options: [{ value: 'IN', label: 'IN' }] });
  });

  it('exports lists as text and empty values as a dash', () => {
    expect(column('groups')?.valueGetter?.(contactRow())).toBe('Bandra Brunch Club · Community: Mumbai Foodies');
    expect(column('communities')?.valueGetter?.(contactRow({ communities: [{ jid: 'x@g.us', name: '' }] }))).toBe('x@g.us');
    expect(column('country')?.valueGetter?.(contactRow({ country: null }))).toBe('—');
    expect(column('last_message_text')?.valueGetter?.(contactRow({ last_message_text: null }))).toBe('—');
  });

  it('draws each cell of a row', () => {
    render(
      <>
        {columns.map((item) => (
          <div key={item.field} data-testid={item.field}>
            {item.cellRenderer?.(contactRow({ is_business: true }))}
          </div>
        ))}
      </>,
    );
    expect(screen.getByTestId('is_business')).toHaveTextContent('Yes');
    expect(screen.getByTestId('is_blocked')).toHaveTextContent('No');
    expect(screen.getByTestId('groups')).toHaveTextContent('Bandra Brunch Club · Community: Mumbai Foodies');
    expect(screen.getByTestId('is_duncit_user')).toHaveTextContent('Not on Duncit');
  });
});
