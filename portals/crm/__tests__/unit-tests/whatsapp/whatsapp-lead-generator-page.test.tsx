import '../helpers/agGridEnv';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import WhatsAppLeadGeneratorPage from '@/pages/tools/whatsapp/WhatsAppLeadGeneratorPage';
import { ExtractionProvider } from '@/pages/tools/whatsapp/extraction';
import { WA_LEAD_STATS } from '@/pages/tools/whatsapp/whatsappQueries';
import { WA_CONTACTS } from '@/pages/tools/whatsapp/browser/browser.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { accountsServer, type AccountsServer } from './accountsServer';
import { connectedAccount, contactRow, facetsMock, opsMock, pageMock, waAccount } from './fixtures';

const statsMock = (over: object = {}): MockedResponse => ({
  request: { query: WA_LEAD_STATS },
  result: { data: { waLeadStats: { __typename: 'WaLeadStats', total_leads: 0, total_communities: 0, total_groups: 0, total_contacts: 0, ...over } } },
});

const renderPage = (accounts: AccountsServer['accounts'], mocks: MockedResponse[] = [], extra: Partial<AccountsServer> = {}) => {
  const fake = accountsServer(accounts, extra);
  renderWithApollo(
    <ExtractionProvider>
      <WhatsAppLeadGeneratorPage />
    </ExtractionProvider>,
    [opsMock(), facetsMock(), pageMock(WA_CONTACTS, 'waContacts', [contactRow()]).mock, ...fake.mocks, ...mocks],
    { route: '/tools/whatsapp' },
  );
  return fake;
};

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WhatsAppLeadGeneratorPage', () => {
  it('opens on the QR to scan when no account is connected, with the lead tools locked', async () => {
    const { called } = renderPage([waAccount()], [statsMock()], { qr: 'data:image/png;base64,UVI=' });

    expect(await screen.findByRole('img', { name: 'WhatsApp QR' })).toBeInTheDocument();
    expect(called('waConnect')).toEqual([{ restart: false, account_id: 'default' }]);
    expect(screen.getByRole('heading', { name: 'WhatsApp Lead Generator' })).toBeInTheDocument();
    expect(await screen.findByText('Connect the WhatsApp number above to extract contacts and groups.')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Communities' })).toBeNull();
    // Nobody types the gateway's address or key any more.
    expect(screen.queryByText('Gateway URL')).toBeNull();
    expect(screen.queryByText('API Key')).toBeNull();
  });

  it('shows the last extraction of an unconnected account under its QR', async () => {
    renderPage([waAccount()], [statsMock({ total_contacts: 900 })]);
    expect(await screen.findByText('The number is not connected. You see the contacts of the last extraction.')).toBeInTheDocument();
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByTestId('wa-link-panel')).toBeInTheDocument();
  });

  it('has the sending health, limits and logs in its header', async () => {
    renderPage([waAccount()], [statsMock()]);
    expect(await screen.findByText('Sending health: Healthy')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sending limits' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logs' })).toBeInTheDocument();
  });

  it('opens the lead tools with a connected account', async () => {
    renderPage([connectedAccount()]);

    expect(await screen.findByText('1 account connected')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Communities' })).toBeInTheDocument();
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.queryByTestId('wa-link-panel')).toBeNull();
    expect(screen.queryByText(/The number is not connected/)).toBeNull();
  });

  it('shows the error when the accounts cannot be read', async () => {
    renderPage([], [], { listError: 'WhatsApp gateway offline' });
    expect(await screen.findByText('WhatsApp gateway offline')).toBeInTheDocument();
  });
});
