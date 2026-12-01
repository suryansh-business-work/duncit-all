import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import { Route } from 'react-router';
import { renderWithProviders } from '../testkit';
import {
  audienceListMock,
  crmAudienceCountsMock,
  crmAudienceFieldsMock,
  makeAudienceListRow,
  makeAudienceRow,
  makeCrmCounts,
  makeCrmLead,
  WA_FIELDS,
} from '../mocks';
import { __setTableRows } from './table-mock';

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
const navigateMock = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router')>()),
  useNavigate: () => navigateMock.fn,
}));

import CrmListDetail from '../../src/pages/crm-audience-page/CrmListDetail';
import AudienceListDetailPage from '../../src/pages/target-audience-page/AudienceListDetailPage';

/** One saved list at /audience/:listId, whichever kind it is and however it updates. */

const SYNCED = '2026-11-30T06:00:00.000Z';
const renderDetail = (mocks: MockedResponse[]) =>
  renderWithProviders(<div />, {
    mocks,
    initialEntries: ['/audience/l1'],
    routes: <Route path="/audience/:listId" element={<AudienceListDetailPage />} />,
  });

beforeEach(() => {
  __setTableRows([]);
  fetchMock.calls.length = 0;
  navigateMock.fn.mockClear();
});

describe('an In-App list', () => {
  it('that is live can be added to and taken from, and has no date it was taken on', async () => {
    __setTableRows([makeAudienceRow()]);
    renderDetail([audienceListMock(makeAudienceListRow({ mode: 'LIVE' }))]);
    expect(await screen.findByText('1,284 people right now')).toBeInTheDocument();
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.queryByText(/fmt:2026-11-30/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add user/ })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Remove from this list' })).toBeInTheDocument();
    expect(fetchMock.calls[0].slice(2, 4)).toEqual(['audienceListMembersTable', { extraVariables: { list_id: 'l1' } }]);
  });

  it('that is fixed offers no way to change who is in it, and says when it was fixed', async () => {
    __setTableRows([makeAudienceRow()]);
    renderDetail([audienceListMock(makeAudienceListRow({ mode: 'FIXED', members_synced_at: SYNCED }))]);
    // Not "right now": it will be the same tomorrow.
    expect(await screen.findByText('1,284 people')).toBeInTheDocument();
    expect(screen.getByText('Fixed')).toBeInTheDocument();
    expect(screen.getByText('Fixed on fmt:2026-11-30')).toBeInTheDocument();
    expect(await screen.findByTestId('table-row')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add user/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove from this list' })).not.toBeInTheDocument();
  });

  it('saved with a search says what it was, and is not everyone', async () => {
    renderDetail([audienceListMock(makeAudienceListRow({ search: 'asha', filters: [] }))]);
    expect(await screen.findByText('Search: asha')).toBeInTheDocument();
    expect(screen.queryByText('No filters — everyone')).not.toBeInTheDocument();
  });

  it('that only grows can still be changed by hand, and says when it last grew', async () => {
    __setTableRows([makeAudienceRow()]);
    renderDetail([audienceListMock(makeAudienceListRow({ mode: 'GROWING', members_synced_at: SYNCED }))]);
    expect(await screen.findByText('Live, add only')).toBeInTheDocument();
    expect(screen.getByText('New matches last added fmt:2026-11-30')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Add user/ })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Remove from this list' })).toBeInTheDocument();
  });
});

describe('a CRM list', () => {
  const crm = (over: Parameters<typeof makeAudienceListRow>[0] = {}) =>
    makeAudienceListRow({
      kind: 'CRM',
      name: 'Pune venues',
      filters: [],
      lead_types: ['VENUE_LEAD', 'HOST_LEAD'],
      crm_match: 'ANY',
      crm_groups: [
        {
          match: 'ALL',
          rules: [
            { field: 'city', op: 'in', value: null, values: ['Pune', 'Goa'] },
            { field: 'has_email', op: 'is_true', value: null, values: [] },
          ],
        },
        { match: 'ANY', rules: [{ field: 'custom:tier', op: 'in', value: null, values: ['gold'] }] },
      ],
      ...over,
    });

  it('says how it was built, how big it is and who is in it, and offers no hand-picking', async () => {
    __setTableRows([makeCrmLead()]);
    renderDetail([
      audienceListMock(crm()),
      crmAudienceFieldsMock(),
      crmAudienceCountsMock('l1', makeCrmCounts({ by_type: [{ lead_type: 'VENUE_LEAD', count: 1000 }, { lead_type: 'HOST_LEAD', count: 284 }] })),
    ]);
    expect(await screen.findByText('Pune venues')).toBeInTheDocument();
    expect(await screen.findByText('City is any of Pune, Goa and Has an email Yes')).toBeInTheDocument();
    expect(await screen.findByText('or Tier is any of Gold')).toBeInTheDocument();

    const counts = within(await screen.findByTestId('crm-audience-counts'));
    for (const text of ['1,284 leads', 'Venue leads · 1,000', 'Host leads · 284', '900 with an email', '1,100 with a phone or WhatsApp number', '850 different email addresses']) {
      expect(counts.getByText(text)).toBeInTheDocument();
    }
    const row = await screen.findByTestId('table-row');
    expect(within(row).getByTestId('cell-name')).toHaveTextContent('Clay StudioBaner, Pune');
    expect(within(row).getByTestId('cell-lead_type')).toHaveTextContent('Venue leads');
    expect(within(row).getByTestId('cell-email')).toHaveTextContent('a***@example.com');
    expect(within(row).getByTestId('cell-phone')).toHaveTextContent('******3210');
    expect(screen.queryByRole('button', { name: /Add user/ })).not.toBeInTheDocument();
    const members = fetchMock.calls.find((call) => call[2] === 'crmAudienceMembersTable');
    expect(members?.[3]).toEqual({ extraVariables: { list_id: 'l1' } });
  });

  it('goes back to the CRM lists', async () => {
    renderDetail([audienceListMock(crm()), crmAudienceFieldsMock(), crmAudienceCountsMock()]);
    fireEvent.click(await screen.findByRole('button', { name: 'Back to Audiences' }));
    expect(navigateMock.fn).toHaveBeenCalledWith('/audience/crm');
  });

  it('with no filters is everyone of its lead types', async () => {
    renderDetail([audienceListMock(crm({ crm_groups: [], lead_types: ['CREATOR_LEAD'] })), crmAudienceFieldsMock(), crmAudienceCountsMock()]);
    expect(await screen.findByText('No filters — everyone')).toBeInTheDocument();
    expect(screen.getByText('Creator leads')).toBeInTheDocument();
  });

  it('saved with a search says what it was beside the filters, and alone is not everyone', async () => {
    const { unmount } = renderDetail([audienceListMock(crm({ search: 'Baner cafe' })), crmAudienceFieldsMock(), crmAudienceCountsMock()]);
    expect(await screen.findByText('Search: Baner cafe')).toBeInTheDocument();
    expect(await screen.findByText('or Tier is any of Gold')).toBeInTheDocument();
    unmount();
    renderDetail([audienceListMock(crm({ search: 'Baner cafe', crm_groups: [] })), crmAudienceFieldsMock(), crmAudienceCountsMock()]);
    expect(await screen.findByText('Search: Baner cafe')).toBeInTheDocument();
    expect(screen.queryByText('No filters — everyone')).not.toBeInTheDocument();
  });

  it('of WhatsApp leads names their type, their stage and how they were picked', async () => {
    __setTableRows([makeCrmLead({ lead_type: 'WA_USER_LEAD', lead_status: 'NOT_INTERESTED', lead_source: 'WhatsApp', email: '', quality_score: null })]);
    renderDetail([
      audienceListMock(crm({ lead_types: ['WA_USER_LEAD'], crm_groups: [{ match: 'ALL', rules: [{ field: 'wa_stage', op: 'in', value: null, values: ['REPLIED'] }] }] })),
      crmAudienceFieldsMock(WA_FIELDS),
      crmAudienceCountsMock('l1', makeCrmCounts({ by_type: [{ lead_type: 'WA_USER_LEAD', count: 1284 }] })),
    ]);
    expect(await screen.findByText('Stage is any of Replied')).toBeInTheDocument();
    expect(await screen.findByText('WhatsApp leads · 1,284')).toBeInTheDocument();
    const row = await screen.findByTestId('table-row');
    expect(within(row).getByTestId('cell-lead_type')).toHaveTextContent('WhatsApp leads');
    expect(within(row).getByTestId('cell-lead_status')).toHaveTextContent('Not interested');
  });

  it('joins its groups the way they are matched', async () => {
    renderDetail([audienceListMock(crm({ crm_match: 'ALL' })), crmAudienceFieldsMock(), crmAudienceCountsMock()]);
    expect(await screen.findByText('and Tier is any of Gold')).toBeInTheDocument();
  });

  it('that is fixed says when its leads were taken', async () => {
    renderDetail([audienceListMock(crm({ mode: 'FIXED', members_synced_at: SYNCED })), crmAudienceFieldsMock(), crmAudienceCountsMock()]);
    expect(await screen.findByText('Fixed on fmt:2026-11-30')).toBeInTheDocument();
  });

  it('whose count fails says why, and still lists its leads', async () => {
    __setTableRows([makeCrmLead({ name: '', area: '', city: '', email: '', phone: '', quality_score: null, lead_source: '', assigned_to: '' })]);
    renderDetail([audienceListMock(crm()), crmAudienceFieldsMock(), crmAudienceCountsMock('l1', makeCrmCounts(), 'This place cannot be put on the map yet')]);
    expect(await screen.findByText('This place cannot be put on the map yet')).toBeInTheDocument();
    expect(screen.queryByTestId('crm-audience-counts')).not.toBeInTheDocument();
    const row = await screen.findByTestId('table-row');
    for (const field of ['name', 'quality_score', 'email', 'phone', 'lead_source', 'assigned_to']) {
      expect(within(row).getByTestId(`cell-${field}`)).toHaveTextContent('—');
    }
  });

  it('read without its filters, as a table row is, is one with none', async () => {
    renderWithProviders(<CrmListDetail list={crm({ crm_groups: undefined, crm_match: undefined })} />, {
      mocks: [crmAudienceFieldsMock(), crmAudienceCountsMock()],
    });
    expect(await screen.findByText('No filters — everyone')).toBeInTheDocument();
  });

  it('names a filter by its key until the CRM says what it is called', async () => {
    renderDetail([audienceListMock(crm()), crmAudienceFieldsMock([]), crmAudienceCountsMock()]);
    expect(await screen.findByText('or custom:tier is any of gold')).toBeInTheDocument();
  });
});
