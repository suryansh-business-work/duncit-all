import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockedResponse } from '@apollo/client/testing';
import { MockedProvider } from '@apollo/client/testing/react';
import { ColorModeProvider } from '@duncit/shell';
import { render, screen, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { ALL_VENUES, CRM_FIELDS, crmAudiencePreviewMock, crmFieldMap, makeCrmCounts, makeCrmLead } from '../mocks';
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

const userMock = vi.hoisted(() => ({ user: { roles: ['MARKETING_MANAGER'] } as { roles: string[] } | null }));
vi.mock('@duncit/user-context', () => ({ useUserData: () => ({ user: userMock.user }) }));

import AudiencePreview from '../../src/pages/crm-audience-page/AudiencePreview';
import CountsPanel from '../../src/pages/crm-audience-page/CountsPanel';
import { emptyCrmAudience, emptyGroup, type CrmAudienceValues } from '../../src/pages/crm-audience-page/crm-audience-form';

/** The live preview: only what the filters really mean is asked, and only once they mean something. */

const fields = crmFieldMap(CRM_FIELDS);
const tree = (values: CrmAudienceValues, mocks: MockedResponse[]) => (
  <MockedProvider mockLinkDefaultOptions={{ delay: 0 }} mocks={mocks}>
    <ColorModeProvider>
      <AudiencePreview values={values} fields={fields} />
    </ColorModeProvider>
  </MockedProvider>
);
const inPune: CrmAudienceValues = {
  ...emptyCrmAudience(),
  groups: [{ match: 'ALL', rules: [{ field: 'city', op: 'in', value: '', values: ['Pune'] }] }],
};
const IN_PUNE = { ...ALL_VENUES, groups: [{ match: 'ALL', rules: [{ field: 'city', op: 'in', value: null, values: ['Pune'] }] }] };
/** Longer than the half second it waits for the marketer to stop. */
const SETTLED = { timeout: 3000 };

beforeEach(() => {
  userMock.user = { roles: ['MARKETING_MANAGER'] };
  __setTableRows([makeCrmLead()]);
  fetchMock.calls.length = 0;
});

describe('AudiencePreview', () => {
  it('counts and lists what the filters hold', async () => {
    render(tree(emptyCrmAudience(), [crmAudiencePreviewMock(ALL_VENUES)]));
    expect(screen.getByRole('heading', { name: 'Preview' })).toBeInTheDocument();
    expect(await screen.findByText('1,284 leads')).toBeInTheDocument();
    expect(await screen.findByTestId('table-row')).toBeInTheDocument();
    const table = fetchMock.calls.at(-1);
    expect(table?.[2]).toBe('crmAudiencePreviewTable');
    expect(table?.[3]).toEqual({ extraVariables: { definition: ALL_VENUES } });
    expect(screen.getByText(/partly hidden/)).toBeInTheDocument();
  });

  it.each([
    ['MARKETING_MANAGER', true],
    ['SUPER_ADMIN', false],
    ['CRM_MANAGER', false],
  ])('says the contacts are partly hidden only to whom they are: %s %s', async (role, hidden) => {
    userMock.user = { roles: [role] };
    render(tree(emptyCrmAudience(), [crmAudiencePreviewMock(ALL_VENUES)]));
    await screen.findByTestId('table-row');
    expect(screen.queryByText(/partly hidden/) !== null).toBe(hidden);
  });

  it('asks again when a filter settles, keeping the last count meanwhile', async () => {
    const mocks = [crmAudiencePreviewMock(ALL_VENUES), crmAudiencePreviewMock(IN_PUNE, makeCrmCounts({ total: 40, by_type: [{ lead_type: 'VENUE_LEAD', count: 40 }] }))];
    const { rerender } = render(tree(emptyCrmAudience(), mocks));
    await screen.findByText('1,284 leads');
    rerender(tree(inPune, mocks));
    // Not asked on the keystroke itself.
    expect(screen.getByText('1,284 leads')).toBeInTheDocument();
    expect(await screen.findByText('40 leads', undefined, SETTLED)).toBeInTheDocument();
    expect(fetchMock.calls.at(-1)?.[3]).toEqual({ extraVariables: { definition: IN_PUNE } });
  });

  it('says a half-finished filter has to be finished, and asks nothing about it', async () => {
    const mocks = [crmAudiencePreviewMock(ALL_VENUES)];
    const { rerender } = render(tree(emptyCrmAudience(), mocks));
    await screen.findByText('1,284 leads');
    rerender(tree({ ...emptyCrmAudience(), groups: [emptyGroup()] }, mocks));
    expect(await screen.findByText('Finish the filters to see who they match.', undefined, SETTLED)).toBeInTheDocument();
    expect(screen.queryByTestId('duncit-table')).not.toBeInTheDocument();
    // An unfinished definition sent to the server would be answered with an error here.
    expect(screen.queryByText(/No more mocked responses/)).not.toBeInTheDocument();
  });

  it('says no lead type is nothing to preview', async () => {
    render(tree({ ...emptyCrmAudience(), lead_types: [] }, []));
    expect(await screen.findByText('Finish the filters to see who they match.')).toBeInTheDocument();
  });

  it('says why it could not count', async () => {
    render(tree(emptyCrmAudience(), [crmAudiencePreviewMock(ALL_VENUES, makeCrmCounts(), 'This place cannot be put on the map yet')]));
    expect(await screen.findByText('This place cannot be put on the map yet')).toBeInTheDocument();
  });
});

describe('CountsPanel', () => {
  it('says it is counting, then nothing at all if there is nothing to say', () => {
    const { unmount } = renderWithProviders(<CountsPanel counts={null} loading />);
    expect(screen.getByText('Counting…')).toBeInTheDocument();
    unmount();
    renderWithProviders(<CountsPanel counts={null} loading={false} />);
    expect(screen.queryByText('Counting…')).not.toBeInTheDocument();
  });

  it('splits by lead type and says how many can be written to, zeros included', () => {
    renderWithProviders(
      <CountsPanel
        counts={makeCrmCounts({ total: 0, by_type: [{ lead_type: 'VENUE_LEAD', count: 0 }, { lead_type: 'CREATOR_LEAD', count: 0 }], with_email: 0, with_whatsapp: 0, unique_emails: 0 })}
        loading={false}
      />,
    );
    const panel = within(screen.getByRole('status'));
    for (const text of ['0 leads', 'Venue leads · 0', 'Creator leads · 0', '0 with an email', '0 with a phone or WhatsApp number', '0 different email addresses']) {
      expect(panel.getByText(text)).toBeInTheDocument();
    }
  });

  it('shows why there is nothing instead of a stale count', () => {
    renderWithProviders(<CountsPanel counts={makeCrmCounts()} loading={false} message="Finish the filters" />);
    expect(screen.getByText('Finish the filters')).toBeInTheDocument();
    expect(screen.queryByTestId('crm-audience-counts')).not.toBeInTheDocument();
  });
});
