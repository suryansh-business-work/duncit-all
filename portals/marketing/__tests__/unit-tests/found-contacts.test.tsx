import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Route } from 'react-router';
import { allFallbackEntries, createTranslator } from '@duncit/app-settings';
import { renderWithProviders } from '../testkit';
import { audienceListMock, crmAudienceCountsMock, crmAudienceFieldsMock, makeAudienceListRow, makeAudienceRow, makeCrmLead } from '../mocks';
import { makeCampaignRecipient } from '../mocks/campaigns.mock';
import { contactMapMock, contactsSeenMock, makeContactMap, makeFoundContact, refreshContactsMock } from '../mocks/found-contacts.mock';
import { __setTableRows, tableById } from './table-mock';

const fetchMock = vi.hoisted(() => ({ calls: [] as unknown[][] }));
vi.mock('@duncit/table', async () => {
  const mock = await import('./table-mock');
  return {
    ...mock,
    useApolloTableFetch: (...args: unknown[]) => {
      fetchMock.calls.push(args);
      return mock.useApolloTableFetch();
    },
  };
});
vi.mock('@duncit/app-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/app-settings')>()),
  useDateFormat: () => ({ formatDateTime: (d: Date | string) => `fmt:${new Date(d).toISOString().slice(0, 10)}` }),
}));
vi.mock('@duncit/location', () => ({ useAdminLocations: () => ({ locations: [] }) }));
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ user: null }) }));

import ContactMapPanel from '../../src/pages/found-contacts/ContactMapPanel';
import FoundChips from '../../src/pages/found-contacts/FoundChips';
import FoundReach from '../../src/pages/found-contacts/FoundReach';
import MappedCell from '../../src/pages/found-contacts/MappedCell';
import { getFoundColumns } from '../../src/pages/found-contacts/columns';
import { foundSourceLabel } from '../../src/pages/found-contacts/labels';
import { FOUND_SOURCES } from '../../src/pages/found-contacts/types';
import { getLeadColumns, getMemberColumns } from '../../src/pages/crm-audience-page/lead-columns';
import { recipientColumns } from '../../src/pages/campaigns/detail/recipients/recipient-columns';
import { getAudienceListColumns } from '../../src/pages/target-audience-page/audience-list-columns';
import AudienceListDetailPage from '../../src/pages/target-audience-page/AudienceListDetailPage';

/** The contacts found by mapping: what a list says of them, and where they stand beside its members. */

const { t } = createTranslator({ locale: 'en-IN', fallback: allFallbackEntries() });
const onChecked = vi.fn();
const panel = (...mocks: MockedResponse[]) => renderWithProviders(<ContactMapPanel listId="l1" onChecked={onChecked} />, { mocks });

beforeEach(() => {
  __setTableRows([]);
  fetchMock.calls.length = 0;
  onChecked.mockClear();
});

describe('the panel of a list', () => {
  it('says what was found, from where and that it is new, and when it was checked', async () => {
    panel(contactMapMock());
    expect(await screen.findByTestId('contact-map-new')).toHaveTextContent('New contact details were found for 3 people in this list.');
    const counts = within(screen.getByTestId('contact-map-counts'));
    for (const text of ['12 emails found', '1 WhatsApp number found', '4 Instagram profiles found', '1 Duncit account found', 'User Management · 10', 'Host leads · 8']) {
      expect(counts.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByText('Last checked fmt:2026-11-30')).toBeInTheDocument();
    expect(onChecked).toHaveBeenCalledWith('2026-11-30T06:00:00.000Z');
  });

  it('is read out by itself when something is new, and counts one person as one', async () => {
    panel(contactMapMock(makeContactMap({ new_people: 1 })));
    const notice = await screen.findByTestId('contact-map-new');
    expect(notice).toHaveTextContent('New contact details were found for 1 person in this list.');
    expect(notice.closest('[aria-live="polite"]')).not.toBeNull();
  });

  it('marks it as read, and then says nothing is new', async () => {
    panel(contactMapMock(), contactsSeenMock());
    fireEvent.click(await screen.findByRole('button', { name: 'Mark as read' }));
    await waitFor(() => expect(screen.queryByTestId('contact-map-new')).not.toBeInTheDocument());
    expect(screen.getByText('12 emails found')).toBeInTheDocument();
  });

  it('checks again, and tells the members to', async () => {
    panel(contactMapMock(makeContactMap({ people: 0, new_people: 0, found: [], sources: [] })), refreshContactsMock(makeContactMap({ checked_at: '2026-12-01T06:00:00.000Z' })));
    expect(await screen.findByText('No missing contact details have been found for this list yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View found contacts' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('12 emails found')).toBeInTheDocument();
    expect(screen.queryByText('No missing contact details have been found for this list yet.')).not.toBeInTheDocument();
    await waitFor(() => expect(onChecked).toHaveBeenLastCalledWith('2026-12-01T06:00:00.000Z'));
  });

  it('says why it could not check, keeps what it knew, and can be asked again', async () => {
    panel(contactMapMock(), refreshContactsMock(makeContactMap(), 'The database is busy'), refreshContactsMock(makeContactMap({ new_people: 0 })));
    await screen.findByText('12 emails found');
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('The database is busy')).toBeInTheDocument();
    expect(screen.getByText('12 emails found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => expect(screen.queryByText('The database is busy')).not.toBeInTheDocument());
  });

  it('says why it could not be opened, and nothing is marked read by a failed try', async () => {
    const { unmount } = panel(contactMapMock(makeContactMap(), 'Audience list not found'));
    expect(await screen.findByText('Audience list not found')).toBeInTheDocument();
    expect(screen.queryByTestId('contact-map-counts')).not.toBeInTheDocument();
    expect(onChecked).not.toHaveBeenCalled();
    unmount();
    panel(contactMapMock(), contactsSeenMock(makeContactMap(), 'Not allowed'));
    fireEvent.click(await screen.findByRole('button', { name: 'Mark as read' }));
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
    expect(screen.getByTestId('contact-map-new')).toBeInTheDocument();
  });

  it('never checked says no date', async () => {
    panel(contactMapMock(makeContactMap({ checked_at: null, people: 0, new_people: 0, found: [], sources: [] })));
    expect(await screen.findByText('No missing contact details have been found for this list yet.')).toBeInTheDocument();
    expect(screen.queryByText(/Last checked/)).not.toBeInTheDocument();
    expect(onChecked).not.toHaveBeenCalled();
  });

  it('lists every found contact when asked, and hides them again', async () => {
    __setTableRows([makeFoundContact()]);
    panel(contactMapMock());
    const show = await screen.findByRole('button', { name: 'View found contacts' });
    expect(show).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(show);
    const row = within(await screen.findByTestId('table-row'));
    expect(row.getByTestId('cell-name')).toHaveTextContent('Asha Rao');
    expect(row.getByTestId('cell-found')).toHaveTextContent('Email');
    expect(row.getByTestId('cell-value')).toHaveTextContent('a***@example.com');
    expect(row.getByTestId('cell-via')).toHaveTextContent('Same number');
    expect(row.getByTestId('cell-source')).toHaveTextContent('User Management: Asha R');
    const call = fetchMock.calls.find((one) => one[2] === 'audienceContactsTable');
    expect(call?.[3]).toEqual({ extraVariables: { list_id: 'l1' } });
    expect(call?.[4]).toEqual(['l1', '2026-11-30T06:00:00.000Z']);
    fireEvent.click(screen.getByRole('button', { name: 'Hide found contacts' }));
    expect(screen.queryByTestId('table-row')).not.toBeInTheDocument();
  });
});

describe('one person', () => {
  const chips = (contacts?: Parameters<typeof FoundChips>[0]['contacts']) => render(<FoundChips contacts={contacts} />);

  it('has a chip for each contact that says how it was found', () => {
    chips([
      makeFoundContact(),
      makeFoundContact({ id: 'f2', found: 'NUMBER', value: '919876543210', via: 'EMAIL', source: 'VENUE_LEAD' }),
      makeFoundContact({ id: 'f3', found: 'ACCOUNT', value: '65f0', via: 'INSTAGRAM' }),
    ]);
    expect(screen.getByLabelText('a***@example.com. Same number in User Management')).toBeInTheDocument();
    expect(screen.getByLabelText('919876543210. Same email in Venue leads')).toBeInTheDocument();
    // An account's id says nothing to a reader.
    expect(screen.getByLabelText('Has a Duncit account. Same Instagram in User Management')).toBeInTheDocument();
    expect(screen.queryByText('65f0')).not.toBeInTheDocument();
  });

  it('opens an Instagram on Instagram, without opening the row it is in', () => {
    const onRow = vi.fn();
    render(
      // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
      <div onClick={onRow}>
        <FoundChips contacts={[makeFoundContact({ found: 'INSTAGRAM', value: 'asha.rao', source: 'INSTAGRAM_CHAT' })]} />
      </div>,
    );
    const link = screen.getByRole('link', { name: '@asha.rao. Same number in Instagram chats' });
    expect(link).toHaveAttribute('href', 'https://www.instagram.com/asha.rao/');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    fireEvent.click(link);
    expect(onRow).not.toHaveBeenCalled();
  });

  it('nothing was found for has a dash', () => {
    chips([]);
    chips(null);
    chips();
    expect(screen.getAllByText('—')).toHaveLength(3);
  });
});

describe('on the lists page', () => {
  it('a list says how many people it maps, and how many are new', () => {
    const { rerender } = render(<MappedCell map={{ people: 1284, new_people: 2 }} />);
    expect(screen.getByText('1,284')).toBeInTheDocument();
    expect(screen.getByText('2 new')).toBeInTheDocument();
    rerender(<MappedCell map={{ people: 5, new_people: 0 }} />);
    expect(screen.queryByText(/new/)).not.toBeInTheDocument();
    rerender(<MappedCell map={{ people: 0, new_people: 0 }} />);
    expect(screen.getByText('—')).toBeInTheDocument();
    rerender(<MappedCell />);
    expect(screen.getByText('—')).toBeInTheDocument();
  });
});

describe('in a campaign', () => {
  it('the audience check says how many are reached on a found contact, and where', () => {
    const { rerender, container } = render(<FoundReach found={[{ source: 'USER', count: 12 }, { source: 'INSTAGRAM_LEAD', count: 1 }]} />);
    expect(screen.getByText('13 of them are reached on contacts found by mapping:')).toBeInTheDocument();
    expect(screen.getByTestId('found-USER')).toHaveTextContent('User Management');
    expect(screen.getByTestId('found-USER')).toHaveTextContent('12');
    expect(screen.getByTestId('found-INSTAGRAM_LEAD')).toHaveTextContent('1');
    rerender(<FoundReach found={[{ source: 'USER', count: 1 }]} />);
    expect(screen.getByText('1 of them is reached on a contact found by mapping:')).toBeInTheDocument();
    rerender(<FoundReach found={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('a person’s row says how their address was found, where the channel has addresses', () => {
    const columns = (channel: 'EMAIL' | 'WHATSAPP' | 'NOTIFICATION') => recipientColumns({ t, channel, numbers: { count: String, money: String } as never, currency: '₹', formatDateTime: String });
    const said = (over: Parameters<typeof makeCampaignRecipient>[0]) => columns('EMAIL').find(({ field }) => field === 'found_source')?.valueGetter?.(makeCampaignRecipient(over));
    expect(said({ found_via: 'NUMBER', found_source: 'USER' })).toBe('Same number in User Management');
    expect(said({})).toBe('—');
    expect(columns('WHATSAPP').map(({ field }) => field)).toContain('found_source');
    expect(columns('NOTIFICATION').map(({ field }) => field)).not.toContain('found_source');
  });
});

describe('the column of the lists page', () => {
  it('counts the people mapped, and none where a list says nothing of it', () => {
    const columns = getAudienceListColumns({ kind: 'CRM', formatDate: () => '', onDelete: vi.fn(), onDuplicate: vi.fn() }, t);
    const count = (over: Parameters<typeof makeAudienceListRow>[0]) => columns.find(({ field }) => field === 'contact_map')?.valueGetter?.(makeAudienceListRow(over));
    expect(count({ contact_map: { people: 14, new_people: 3 } })).toBe(14);
    expect(count({})).toBe(0);
  });
});

describe('where a contact was found', () => {
  it('is named for every source, as a reader knows it', () => {
    expect(FOUND_SOURCES.map((source) => foundSourceLabel(t, source))).toEqual([
      'User Management',
      'Venue leads',
      'Host leads',
      'Ecomm leads',
      'Creator leads',
      'Community leads',
      'Marketing leads',
      'Instagram leads',
      'Instagram chats',
      'Hosts',
      'Venues',
    ]);
  });

  it('is not named when the viewer may not know the lead, and a nameless person is a dash', () => {
    const columns = getFoundColumns(t, () => '');
    const value = (field: string, over: Parameters<typeof makeFoundContact>[0]) => columns.find((column) => column.field === field)?.valueGetter?.(makeFoundContact(over));
    expect(value('source', { source: 'HOST_LEAD', source_name: '' })).toBe('Host leads');
    expect(value('name', { name: '' })).toBe('—');
    expect(value('value', { found: 'INSTAGRAM', value: 'asha' })).toBe('@asha');
  });
});

describe('the members of a saved list', () => {
  const open = (mocks: MockedResponse[]) =>
    renderWithProviders(<div />, { mocks, initialEntries: ['/audience/l1'], routes: <Route path="/audience/:listId" element={<AudienceListDetailPage />} /> });
  const found = [makeFoundContact(), makeFoundContact({ id: 'f2', found: 'INSTAGRAM', value: 'asha.rao' })];

  it('of accounts have what was found, and are asked for again once it was', async () => {
    __setTableRows([makeAudienceRow({ found_contacts: found })]);
    open([audienceListMock(makeAudienceListRow()), contactMapMock()]);
    await screen.findByText('12 emails found');
    const table = within(tableById('marketing-target-audience'));
    expect((await table.findAllByTestId('cell-found_contacts'))[0]).toHaveTextContent('a***@example.com');
    expect(table.getByRole('link', { name: /@asha\.rao/ })).toBeInTheDocument();
    const members = fetchMock.calls.filter((call) => call[2] === 'audienceListMembersTable').map((call) => call[4]);
    expect(members[0]).toEqual(['l1', '']);
    expect(members.at(-1)).toEqual(['l1', '2026-11-30T06:00:00.000Z']);
  });

  it.each(['LIVE', 'FIXED'] as const)('of CRM leads have it too, in a %s list', async (mode) => {
    __setTableRows([makeCrmLead({ found_contacts: found })]);
    open([audienceListMock(makeAudienceListRow({ kind: 'CRM', mode, lead_types: ['VENUE_LEAD'], filters: [] })), crmAudienceFieldsMock(), crmAudienceCountsMock(), contactMapMock()]);
    await screen.findByText('12 emails found');
    const table = within(tableById('marketing-crm-audience-leads'));
    expect((await table.findAllByTestId('cell-found_contacts'))[0]).toHaveTextContent('a***@example.com');
    const versions = fetchMock.calls.filter((call) => call[2] === 'crmAudienceMembersTable').map((call) => (call[4] as string[])[0]);
    expect(versions.at(-1)).toContain('2026-11-30T06:00:00.000Z');
  });

  it('have the column, which a preview before saving has not', () => {
    const fields = (columns: { field?: string }[]) => columns.map(({ field }) => field);
    const member = fields(getMemberColumns(t, () => ''));
    expect(member[member.indexOf('phone') + 1]).toBe('found_contacts');
    expect(fields(getLeadColumns(t, () => ''))).not.toContain('found_contacts');
    expect(getMemberColumns(t, () => '').find(({ field }) => field === 'found_contacts')?.valueGetter?.(makeCrmLead({ found_contacts: found }))).toBe('a***@example.com, @asha.rao');
    expect(getMemberColumns(t, () => '').find(({ field }) => field === 'found_contacts')?.valueGetter?.(makeCrmLead())).toBe('');
  });
});
