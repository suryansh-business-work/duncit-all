/**
 * Integration Logs: the table's columns and filters, the details drawer with
 * the masked request and response, and retrying a failed delivery from it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { notifyError, notifySuccess } from '@duncit/dialogs';

import IntegrationLogsTable from '../src/logs/IntegrationLogsTable';
import IntegrationLogsPage from '../src/logs/IntegrationLogsPage';
import { ONBOARDING_INTEGRATION_LOGS_TABLE, RETRY_ONBOARDING_DELIVERY } from '../src/queries';
import { mutationOf, resetApollo } from './hooks-mock';
import { log } from './fixtures';
import { formatDateTime, tableFetchCalls, tableRows } from './module-mocks';
import { en, renderWithProviders } from './testkit';

vi.mock('@apollo/client/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client/react')>()),
  ...(await import('./hooks-mock')).hooks,
}));
vi.mock('@duncit/table', async () => (await import('./module-mocks')).tableModule);
vi.mock('@duncit/dialogs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@duncit/dialogs')>()),
  notifyError: vi.fn(),
  notifySuccess: vi.fn(),
}));
vi.mock('@duncit/app-settings', async (importOriginal) => {
  const { formatDateTime: format } = await import('./module-mocks');
  return { ...(await importOriginal<typeof import('@duncit/app-settings')>()), useDateFormat: () => ({ formatDateTime: format }) };
});

const ns = 'onboardingIntegrations.logs';

beforeEach(() => {
  resetApollo();
  tableFetchCalls.length = 0;
  tableRows.current = [log(), log({ id: 'l2', kind: 'API_REQUEST', status: 'SUCCESS', source: null, created_at: null, delivery_id: null, request: '', response: '', crm_lead_id: '' })];
  vi.mocked(notifyError).mockClear();
  vi.mocked(notifySuccess).mockClear();
});

describe('IntegrationLogsTable', () => {
  it('reads onboardingIntegrationLogsTable under the id it is given, with server-side filters', () => {
    renderWithProviders(<IntegrationLogsTable tableId="developers-logs" />);
    expect(tableFetchCalls[0].slice(1, 3)).toEqual([ONBOARDING_INTEGRATION_LOGS_TABLE, 'onboardingIntegrationLogsTable']);
    expect(screen.getByTestId('table-developers-logs')).toHaveAccessibleName(en(`${ns}.search`));
    expect(screen.getByTestId('table-empty')).toHaveTextContent(en(`${ns}.empty`));
    expect(screen.getByTestId('table-filters')).toHaveTextContent('status:SUCCESS|FAILED|RETRYING|SKIPPED');
    expect(screen.getByTestId('table-filters')).toHaveTextContent('source:APP|WEBSITE|WHATSAPP|API|CRM|MCP');
  });

  it('shows each row in words, with its timing and a coloured status', () => {
    renderWithProviders(<IntegrationLogsTable />);
    expect(screen.getByTestId('table-onboarding-integration-logs')).toBeInTheDocument();
    expect(screen.getByTestId('cell-l1-created_at')).toHaveTextContent(formatDateTime('2026-12-07T09:00:00.000Z'));
    expect(screen.getByTestId('cell-l1-kind')).toHaveTextContent(en(`${ns}.kinds.CALLBACK`));
    expect(screen.getByTestId('cell-l1-status')).toHaveTextContent(en(`${ns}.statuses.FAILED`));
    expect(screen.getByTestId('cell-l1-status')).toHaveAttribute('data-value', en(`${ns}.statuses.FAILED`));
    expect(screen.getByTestId('cell-l1-actions')).toHaveAttribute('data-value', '');
    expect(screen.getByTestId('cell-l1-source')).toHaveTextContent('API');
    expect(screen.getByTestId('cell-l1-duration_ms')).toHaveTextContent(en(`${ns}.durationMs`, { ms: 42 }));
    expect(screen.getByTestId('cell-l2-source')).toHaveTextContent('');
    expect(screen.getByTestId('cell-l2-created_at')).toHaveTextContent('');
  });

  it('opens a row in the drawer with every filled fact and the masked bodies', async () => {
    renderWithProviders(<IntegrationLogsTable />);
    expect(screen.getByTestId('log-view-l1')).toHaveAccessibleName(en(`${ns}.view`));
    fireEvent.click(screen.getByTestId('log-view-l1'));
    const drawer = within(await screen.findByTestId('log-drawer'));
    expect(drawer.getByText(en(`${ns}.details`))).toBeInTheDocument();
    expect(drawer.getByText('DUN-HOST-1')).toBeInTheDocument();
    expect(drawer.getByText('corr-1')).toBeInTheDocument();
    // An empty fact (no CRM lead) is left out, not shown blank.
    expect(drawer.queryByText(en(`${ns}.crmLead`))).toBeNull();
    expect(drawer.getByLabelText(en(`${ns}.request`))).toHaveTextContent('"phone": "******0100"');
    expect(drawer.getByLabelText(en(`${ns}.response`))).toHaveTextContent('not json');
    fireEvent.click(drawer.getByRole('button', { name: en('onboardingIntegrations.close') }));
    await waitFor(() => expect(screen.queryByTestId('log-drawer')).toBeNull());
  });

  it('retries the failed delivery from the drawer, and closes it when that works', async () => {
    mutationOf(RETRY_ONBOARDING_DELIVERY).mockRejectedValueOnce(new Error('Delivery is already being sent')).mockRejectedValueOnce({}).mockResolvedValueOnce({ data: {} });
    renderWithProviders(<IntegrationLogsTable />);
    fireEvent.click(screen.getByTestId('log-view-l1'));
    fireEvent.click(await screen.findByTestId('log-retry-delivery'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith('Delivery is already being sent'));
    fireEvent.click(screen.getByTestId('log-retry-delivery'));
    await waitFor(() => expect(notifyError).toHaveBeenCalledWith(en('onboardingIntegrations.deliveries.retryFailed')));
    fireEvent.click(screen.getByTestId('log-retry-delivery'));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalledWith(en('onboardingIntegrations.deliveries.retried')));
    expect(mutationOf(RETRY_ONBOARDING_DELIVERY)).toHaveBeenCalledWith({ variables: { id: 'd1' } });
    await waitFor(() => expect(screen.queryByTestId('log-drawer')).toBeNull());
  });

  it('offers no retry for a row with no delivery, and shows no empty body blocks', async () => {
    renderWithProviders(<IntegrationLogsTable />);
    fireEvent.click(screen.getByTestId('log-view-l2'));
    const drawer = within(await screen.findByTestId('log-drawer'));
    expect(drawer.queryByTestId('log-retry-delivery')).toBeNull();
    expect(drawer.queryByText(en(`${ns}.request`))).toBeNull();
    expect(drawer.queryByText(en(`${ns}.source`))).toBeNull();
  });
});

describe('IntegrationLogsPage', () => {
  it('titles the page and shows the logs table under the id the portal gives it', () => {
    renderWithProviders(<IntegrationLogsPage tableId="developers-onboarding-logs" />);
    expect(screen.getByRole('heading', { level: 1, name: en('onboardingIntegrations.logsTitle') })).toBeInTheDocument();
    expect(screen.getByText(en('onboardingIntegrations.logsSubtitle'))).toBeInTheDocument();
    expect(screen.getByTestId('table-developers-onboarding-logs')).toBeInTheDocument();
  });
});
