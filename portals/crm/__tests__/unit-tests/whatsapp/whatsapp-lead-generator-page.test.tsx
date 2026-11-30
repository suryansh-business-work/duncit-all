import '../helpers/agGridEnv';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { MockedResponse } from '@apollo/client/testing';
import { logs } from '@duncit/logs';
import WhatsAppLeadGeneratorPage from '@/pages/tools/whatsapp/WhatsAppLeadGeneratorPage';
import { ExtractionProvider } from '@/pages/tools/whatsapp/extraction';
import { WA_CONNECTION, WA_DISCONNECT, WA_LEAD_STATS, WA_STATUS } from '@/pages/tools/whatsapp/whatsappQueries';
import { WA_CONTACTS } from '@/pages/tools/whatsapp/browser/browser.gql';
import { renderWithApollo } from '../helpers/renderWithApollo';
import { contactRow, facetsMock, opsMock, pageMock, waConnection } from './fixtures';

const connectionMock = (connection: ReturnType<typeof waConnection>): MockedResponse => ({
  request: { query: WA_CONNECTION },
  result: { data: { waConnection: connection } },
});

const statsMock = (over: object = {}): MockedResponse => ({
  request: { query: WA_LEAD_STATS },
  result: { data: { waLeadStats: { __typename: 'WaLeadStats', total_leads: 0, total_communities: 0, total_groups: 0, total_contacts: 0, ...over } } },
});
const statusMock: MockedResponse = {
  request: { query: WA_STATUS },
  result: { data: { waStatus: waConnection() } },
  maxUsageCount: Number.POSITIVE_INFINITY,
};

const renderPage = (mocks: MockedResponse[]) =>
  renderWithApollo(
    <ExtractionProvider>
      <WhatsAppLeadGeneratorPage />
    </ExtractionProvider>,
    [opsMock(), facetsMock(), pageMock(WA_CONTACTS, 'waContacts', [contactRow()]).mock, ...mocks],
    { route: '/tools/whatsapp' },
  );

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('WhatsAppLeadGeneratorPage', () => {
  it('starts an unconnected account on the Gateway step, with the lead tools locked', async () => {
    renderPage([connectionMock(waConnection()), statusMock, statsMock()]);

    expect(await screen.findByText('How do I get the API key?')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'WhatsApp Lead Generator' })).toBeInTheDocument();
    expect(await screen.findByText('Connect the WhatsApp number above to extract contacts and groups.')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Communities' })).toBeNull();
  });

  it('shows the last extraction of an unconnected account, and still links it first', async () => {
    renderPage([connectionMock(waConnection()), statusMock, statsMock({ total_contacts: 900 })]);
    expect(await screen.findByText('The number is not connected. You see the contacts of the last extraction.')).toBeInTheDocument();
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.getByText('How do I get the API key?')).toBeInTheDocument();
  });

  it('has the sending health, limits and logs in its header', async () => {
    renderPage([connectionMock(waConnection()), statusMock, statsMock()]);
    expect(await screen.findByText('Sending health: Healthy')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sending limits' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Logs' })).toBeInTheDocument();
  });

  it('opens the lead tools once the account is connected', async () => {
    renderPage([connectionMock(waConnection({ status: 'CONNECTED', phone: '919812345678' }))]);

    expect(await screen.findByText('+919812345678')).toBeInTheDocument();
    expect(await screen.findByRole('tab', { name: 'Communities' })).toBeInTheDocument();
    expect(await screen.findByText('Ravi Kumar')).toBeInTheDocument();
    expect(screen.queryByText('How do I get the API key?')).toBeNull();
    expect(screen.queryByText(/The number is not connected/)).toBeNull();
  });

  it('shows the error when the connection cannot be read', async () => {
    renderPage([{ request: { query: WA_CONNECTION }, error: new Error('WhatsApp gateway offline') }]);
    expect(await screen.findByText('WhatsApp gateway offline')).toBeInTheDocument();
  });

  it('logs a refresh that fails after the connection changed', async () => {
    const logError = vi.spyOn(logs.portal.crm, 'error').mockImplementation(() => undefined);
    renderPage([
      connectionMock(waConnection({ status: 'CONNECTED', phone: '919812345678' })),
      { request: { query: WA_DISCONNECT }, result: { data: { waDisconnect: waConnection() } } },
      { request: { query: WA_CONNECTION }, error: new Error('Refresh failed') },
    ]);

    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect' }));

    await waitFor(() =>
      expect(logError).toHaveBeenCalledWith(
        'WhatsAppLeadGeneratorPage',
        'handleChanged',
        expect.objectContaining({ msg: 'waConnection refetch failed' }),
      ),
    );
  });
});
