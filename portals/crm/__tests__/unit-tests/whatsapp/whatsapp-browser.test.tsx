import '../helpers/agGridEnv';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { NotifyHost } from '@duncit/dialogs';
import { WA_EXTRACTION_POLL_MS } from '@duncit/utils';
import WhatsAppBrowser from '@/pages/tools/whatsapp/browser';
import { ExtractionProvider } from '@/pages/tools/whatsapp/extraction';
import { WA_EXTRACTION, WA_START_EXTRACTION, type WaExtraction } from '@/pages/tools/whatsapp/whatsappQueries';
import { WA_COMMUNITIES, WA_CONTACTS, WA_GROUPS, WA_RESOLVE_HIDDEN_NUMBERS } from '@/pages/tools/whatsapp/browser/browser.gql';
import { clearToken, setToken } from '@/lib/session';
import { renderWithApollo } from '../helpers/renderWithApollo';
import {
  aiJobMock,
  connectedAccount,
  contactRow,
  extractionJob,
  facetsMock,
  groupRow,
  pageMock,
  recordingMock,
  twoAccounts,
  waAccount,
} from './fixtures';
import type { WaAccount } from '@/components/wa-shared/waAccounts.gql';
import { clickRow } from './gridMock';

vi.mock('@duncit/table', async (importOriginal) => {
  const { recordGrid } = await import('./gridMock');
  return recordGrid(await importOriginal<typeof import('@duncit/table')>());
});

const community = { id: 'c1', community_jid: 'c1@g.us', name: 'Mumbai Foodies', groups_count: 4, members_count: 310, accounts: ['919812345678'] };
const jobMock = (job: WaExtraction | null, uses = Number.POSITIVE_INFINITY): MockedResponse => ({
  request: { query: WA_EXTRACTION },
  result: { data: { waExtraction: job } },
  maxUsageCount: uses,
});

interface BrowserOptions {
  route?: string;
  connected?: boolean;
  accounts?: WaAccount[];
  facets?: MockedResponse;
  job?: MockedResponse[];
  communityName?: string;
}

const renderBrowser = (mocks: MockedResponse[] = [], options: BrowserOptions = {}) => {
  const contacts = pageMock(WA_CONTACTS, 'waContacts', [contactRow()]);
  const groups = pageMock(WA_GROUPS, 'waGroups', [groupRow()]);
  const communities = pageMock(WA_COMMUNITIES, 'waCommunities', [{ ...community, name: options.communityName ?? community.name }]);
  renderWithApollo(
    <ExtractionProvider>
      <WhatsAppBrowser accounts={options.accounts ?? [options.connected === false ? waAccount() : connectedAccount()]} />
      <NotifyHost />
    </ExtractionProvider>,
    [...(options.job ?? [jobMock(null)]), options.facets ?? facetsMock(), aiJobMock(null), contacts.mock, groups.mock, communities.mock, ...mocks],
    { route: options.route ?? '/tools/whatsapp' },
  );
  return { contacts, groups, communities };
};

beforeEach(() => {
  // The session token lives in the same store, so it is set after the clear.
  window.localStorage.clear();
  setToken('fixture-session');
});

afterEach(() => {
  vi.useRealTimers();
  clearToken();
});

describe('WhatsAppBrowser tabs', () => {
  it('opens on Users and keeps the open tab in the address', async () => {
    renderBrowser();
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Users', 'Groups', 'Communities']);
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Groups' }));
    expect(await screen.findByText('Bandra Brunch Club')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent('/tools/whatsapp?selectedtab=groups');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName('Groups');
  });

  it('drills from a community to its groups and from a group to its people', async () => {
    const { contacts, groups } = renderBrowser([], { route: '/tools/whatsapp?selectedtab=communities' });
    expect(await screen.findByText('Mumbai Foodies')).toBeInTheDocument();
    expect(screen.getByText('310')).toBeInTheDocument();

    clickRow(community);
    expect(await screen.findByText('Bandra Brunch Club')).toBeInTheDocument();
    expect(screen.getByText('Community: Mumbai Foodies')).toBeInTheDocument();
    expect(groups.inputs().at(-1)).toMatchObject({ community_jid: 'c1@g.us', page: 1 });

    clickRow(groupRow());
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Group' })).toHaveValue('Bandra Brunch Club');
    expect(contacts.inputs().at(-1)).toMatchObject({ group_jid: 'g1@g.us' });
  });

  it('dashes a community without a name', async () => {
    renderBrowser([], { route: '/tools/whatsapp?selectedtab=communities', communityName: '' });
    await screen.findByText('310');
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('widens the groups again when the community is cleared', async () => {
    const { groups } = renderBrowser([], { route: '/tools/whatsapp?selectedtab=communities' });
    await screen.findByText('Mumbai Foodies');
    clickRow(community);
    const chip = (await screen.findByText('Community: Mumbai Foodies')).parentElement as HTMLElement;
    fireEvent.click(within(chip).getByTestId('CancelIcon'));
    await waitFor(() => expect(groups.inputs().at(-1)).not.toHaveProperty('community_jid'));
    expect(screen.queryByText('Community: Mumbai Foodies')).toBeNull();
  });

  it('still shows the last extraction when the number is not connected, with extracting off', async () => {
    renderBrowser([], { connected: false });
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByText('The number is not connected. You see the contacts of the last extraction.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Extract contacts and groups' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Find hidden numbers' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'More ways to extract' })).toBeDisabled();
  });
});

describe('showing one account', () => {
  const FIRST = '919812345678';
  const SECOND = '919800000002';
  const facets = () =>
    facetsMock({
      groups: [],
      communities: [],
      countries: [],
      accounts: [
        { value: SECOND, label: `+${SECOND}`, count: 40 },
        { value: '910000000000', label: '+910000000000', count: 7 },
      ],
    });
  const pick = async (name: string) => {
    fireEvent.mouseDown(await screen.findByRole('combobox', { name: 'Account' }));
    fireEvent.click(await screen.findByRole('option', { name }));
  };

  it('offers all of them, the linked ones and those logged out since', async () => {
    renderBrowser([], { accounts: twoAccounts(), facets: facets() });
    expect(await screen.findByText('All accounts')).toBeInTheDocument();
    await screen.findByText('Ravi Kumar');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Account' }));
    await waitFor(() =>
      expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
        'All accounts',
        `+${FIRST}`,
        `Meera (+${SECOND}) (40)`,
        '+910000000000 (7)',
      ]),
    );
  });

  it('limits people, groups and communities to it, and shows everyone again', async () => {
    const { contacts, groups, communities } = renderBrowser([], { accounts: twoAccounts(), facets: facets() });
    await screen.findByText('Ravi Kumar');
    expect(contacts.inputs().at(-1)).not.toHaveProperty('account');
    await pick(`Meera (+${SECOND}) (40)`);
    await waitFor(() => expect(contacts.inputs().at(-1)).toMatchObject({ account: SECOND, page: 1 }));
    fireEvent.click(screen.getByRole('tab', { name: 'Groups' }));
    await waitFor(() => expect(groups.inputs().at(-1)).toMatchObject({ account: SECOND }));
    fireEvent.click(screen.getByRole('tab', { name: 'Communities' }));
    await waitFor(() => expect(communities.inputs().at(-1)).toMatchObject({ account: SECOND }));
    await pick('All accounts');
    await waitFor(() => expect(communities.inputs().at(-1)).not.toHaveProperty('account'));
  });

  it('drops a group picked before, which may not be one of its groups', async () => {
    const { contacts } = renderBrowser([], { accounts: twoAccounts(), facets: facets(), route: '/tools/whatsapp?selectedtab=groups' });
    await screen.findByText('Bandra Brunch Club');
    clickRow(groupRow());
    await waitFor(() => expect(contacts.inputs().at(-1)).toMatchObject({ group_jid: 'g1@g.us' }));
    await pick(`Meera (+${SECOND}) (40)`);
    await waitFor(() => expect(contacts.inputs().at(-1)).toMatchObject({ account: SECOND }));
    expect(contacts.inputs().at(-1)).not.toHaveProperty('group_jid');
  });

  it('extracts that account alone, and not one that is not connected', async () => {
    const start = recordingMock(WA_START_EXTRACTION, { data: { waStartExtraction: extractionJob() } });
    renderBrowser([start.mock], { accounts: twoAccounts(), facets: facets(), job: [jobMock(null, 1), jobMock(null, 1), jobMock(null)] });
    await screen.findByText('Ravi Kumar');
    await pick('+910000000000 (7)');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Extract contacts and groups' })).toBeDisabled());
    fireEvent.mouseOver(screen.getByRole('button', { name: 'Extract contacts and groups' }).parentElement as HTMLElement);
    expect(await screen.findByText('This account is not connected.')).toBeInTheDocument();
    await pick(`Meera (+${SECOND}) (40)`);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Extract contacts and groups' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Extract contacts and groups' }));
    await waitFor(() => expect(start.seen).toHaveBeenCalledWith({ input: { read_messages: false, account_id: 'a1' } }));
  });

  it('is not offered before any account is known', async () => {
    renderBrowser([], { connected: false, facets: facetsMock({ groups: [], communities: [], countries: [], accounts: [] }) });
    await screen.findByText('Ravi Kumar');
    expect(screen.queryByRole('combobox', { name: 'Account' })).toBeNull();
  });
});

describe('extracting', () => {
  const startMock = (read_messages: boolean) => {
    const started = vi.fn(() => ({ data: { waStartExtraction: extractionJob() } }));
    const mock: MockedResponse = { request: { query: WA_START_EXTRACTION, variables: { input: { read_messages } } }, result: started };
    return { started, mock };
  };

  it('starts from the main button and cannot be started twice', async () => {
    const { started, mock } = startMock(false);
    renderBrowser([mock], { job: [jobMock(null, 1), jobMock(extractionJob())] });
    await screen.findByText('Ravi Kumar');
    fireEvent.click(screen.getByRole('button', { name: 'Extract contacts and groups' }));
    expect(await screen.findByRole('button', { name: 'Extracting' })).toBeDisabled();
    expect(started).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'More ways to extract' })).toBeDisabled();
  });

  it('reads recent messages too when that is picked', async () => {
    const { started, mock } = startMock(true);
    renderBrowser([mock], { job: [jobMock(null, 1), jobMock(extractionJob())] });
    await screen.findByText('Ravi Kumar');
    fireEvent.click(screen.getByRole('button', { name: 'More ways to extract' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Extract and read recent group messages (slower)' }));
    await waitFor(() => expect(started).toHaveBeenCalledTimes(1));
  });

  it('offers the plain extraction in the menu too', async () => {
    const { started, mock } = startMock(false);
    renderBrowser([mock], { job: [jobMock(null, 1), jobMock(extractionJob())] });
    await screen.findByText('Ravi Kumar');
    fireEvent.click(screen.getByRole('button', { name: 'More ways to extract' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Extract contacts and groups' }));
    await waitFor(() => expect(started).toHaveBeenCalledTimes(1));
  });

  it('closes the menu on Escape without starting anything', async () => {
    const { started, mock } = startMock(false);
    renderBrowser([mock]);
    await screen.findByText('Ravi Kumar');
    fireEvent.click(screen.getByRole('button', { name: 'More ways to extract' }));
    fireEvent.keyDown(await screen.findByRole('menu'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(started).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Extract contacts and groups' })).toBeEnabled();
  });

  it('reads the open table again when a job finishes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { contacts } = renderBrowser([], { job: [jobMock(extractionJob(), 1), jobMock(extractionJob({ status: 'DONE' }))] });
    await screen.findByText('Ravi Kumar');
    const before = contacts.inputs().length;
    await vi.advanceTimersByTimeAsync(WA_EXTRACTION_POLL_MS + 100);
    await waitFor(() => expect(contacts.inputs().length).toBeGreaterThan(before));
  });
});

describe('finding hidden numbers', () => {
  it('says how many were found and reads the table again', async () => {
    const { mock } = recordingMock(WA_RESOLVE_HIDDEN_NUMBERS, { data: { waResolveHiddenNumbers: 12 } });
    const { contacts } = renderBrowser([mock]);
    await screen.findByText('Ravi Kumar');
    const before = contacts.inputs().length;
    fireEvent.click(screen.getByRole('button', { name: 'Find hidden numbers' }));
    expect(await screen.findByTestId('notify-success')).toHaveTextContent('12 hidden numbers found');
    await waitFor(() => expect(contacts.inputs().length).toBeGreaterThan(before));
  });

  it.each([0, null])('says when there were none: %s', async (waResolveHiddenNumbers) => {
    renderBrowser([recordingMock(WA_RESOLVE_HIDDEN_NUMBERS, { data: { waResolveHiddenNumbers } }).mock]);
    fireEvent.click(screen.getByRole('button', { name: 'Find hidden numbers' }));
    expect(await screen.findByTestId('notify-info')).toHaveTextContent('WhatsApp did not show any more numbers.');
  });

  it('says why it failed', async () => {
    renderBrowser([{ request: { query: WA_RESOLVE_HIDDEN_NUMBERS, variables: () => true }, error: new Error('The gateway could not be reached') }]);
    fireEvent.click(screen.getByRole('button', { name: 'Find hidden numbers' }));
    expect(await screen.findByTestId('notify-error')).toHaveTextContent('The gateway could not be reached');
  });
});
