/**
 * Environment › Vobiz › Applications: the three purposes in order, the URLs to
 * paste into Vobiz, Import and Check, and the row actions a purpose not saved
 * yet may take. Test and Push have their own suite (VobizTestPush).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { vobizTable } from '../mocks/vobiz-table';
import { AI, BASE, CRM, CUSTOM, SUPPORT, appsView } from '../mocks/vobiz.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/vobiz-table')).VobizTable }));

import AppsPanel from '../../src/pages/environment/vobiz/apps';

const writeText = vi.fn();
const seed = (apps = [CUSTOM, AI, SUPPORT, CRM], over = {}) => {
  ops.q.TelephonyApps = { data: { telephonyApps: appsView(apps, over) } };
};
const draw = () => renderWithProviders(<AppsPanel />);
const row = (id: string) => within(screen.getByTestId(`row-${id}`));
const cell = (id: string, col: string) => screen.getByTestId(`row-${id}`).querySelector(`[data-col="${col}"]`);

beforeEach(() => {
  resetOps();
  vobizTable.search = '';
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText }, configurable: true });
  seed();
});

describe('the applications list', () => {
  it('shows a spinner while the list loads, and the error when it fails', () => {
    ops.q.TelephonyApps = { loading: true };
    const { unmount } = draw();
    expect(screen.queryByTestId('vobiz-apps-panel')).not.toBeInTheDocument();
    unmount();
    ops.q.TelephonyApps = { error: new Error('Vobiz is not configured') };
    draw();
    expect(screen.getByText('Vobiz is not configured')).toBeInTheDocument();
  });

  it('lists CRM calls, the support line and AI calls in that order, custom ones after them', async () => {
    draw();
    await screen.findByTestId('row-app-crm_calls');
    const ids = screen.getAllByRole('row').map((r) => r.dataset.testid);
    expect(ids).toEqual(['row-app-crm_calls', 'row-new-inbound_support', 'row-app-ai_calls', 'row-app-custom']);
  });

  it('shows each column: purpose, name, Vobiz id, sync status, numbers and last synced', async () => {
    draw();
    await screen.findByTestId('row-app-crm_calls');
    expect(cell('app-crm_calls', 'label')).toHaveAttribute('data-value', 'CRM calls');
    expect(cell('app-crm_calls', 'name')).toHaveAttribute('data-value', 'duncit-staging-crm_calls');
    expect(cell('app-crm_calls', 'remote_app_id')).toHaveAttribute('data-value', 'vz-crm_calls');
    expect(cell('new-inbound_support', 'remote_app_id')).toHaveAttribute('data-value', 'Not on Vobiz yet');
    expect(cell('app-crm_calls', 'attached_numbers')).toHaveAttribute('data-value', '+911234567890, +911234567891');
    expect(cell('new-inbound_support', 'last_synced_at')).toHaveAttribute('data-value', 'Never');
    expect(cell('app-crm_calls', 'last_synced_at')?.getAttribute('data-value')).toMatch(/2026/);
    expect(row('app-crm_calls').getByText('In sync')).toBeInTheDocument();
    expect(row('new-inbound_support').getByText('Never synced')).toBeInTheDocument();
    expect(row('app-ai_calls').getByText('Drift').closest('.MuiChip-root')).toHaveAttribute('title', 'Answer URL differs');
    expect(row('app-custom').getByText('Error')).toBeInTheDocument();
    expect(cell('app-custom', 'sync_status')).toHaveAttribute('data-value', 'Error');
  });

  it('matches the search on the purpose, name, Vobiz id and numbers', async () => {
    vobizTable.search = '+911234567891';
    draw();
    await screen.findByTestId('row-app-crm_calls');
    expect(screen.getAllByRole('row')).toHaveLength(1);
  });

  it('says when there is nothing to list', async () => {
    seed([]);
    draw();
    expect(await screen.findByText('No applications yet. Import them from Vobiz, or edit a purpose to add it.')).toBeInTheDocument();
  });

  it('names the environment, in red on production', () => {
    const { unmount } = draw();
    expect(screen.getByText('Environment: staging').closest('.MuiChip-root')).not.toHaveClass('MuiChip-colorError');
    unmount();
    seed(undefined, { env: 'production' });
    draw();
    expect(screen.getByText('Environment: production').closest('.MuiChip-root')).toHaveClass('MuiChip-colorError');
  });
});

describe('what to paste into Vobiz', () => {
  it('shows the Answer, Hangup and Fallback URLs of every application with their method, read-only', () => {
    draw();
    const crm = within(screen.getByTestId('vobiz-paste-app-crm_calls'));
    expect(crm.getByText('CRM calls: duncit-staging-crm_calls')).toBeInTheDocument();
    const answer = crm.getByLabelText('Answer URL (method POST)');
    expect(answer).toHaveValue(`${BASE}/vobiz/inbound/crm_calls/answer`);
    expect(answer).toHaveAttribute('readonly');
    expect(crm.getByLabelText('Hangup URL (method POST)')).toHaveValue(`${BASE}/vobiz/inbound/crm_calls/hangup`);
    expect(crm.getByLabelText('Fallback URL (method POST)')).toHaveValue(`${BASE}/vobiz/inbound/crm_calls/fallback`);
    expect(screen.getByText('In each application on Vobiz, keep Public URI and Default Endpoint switched off.')).toBeInTheDocument();
    expect(screen.getByText(`Every URL is built from this server: ${BASE}`)).toBeInTheDocument();
  });

  it('copies a URL, and has nothing to copy where there is no URL yet', async () => {
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'Copy the Answer URL of duncit-staging-crm_calls' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(`${BASE}/vobiz/inbound/crm_calls/answer`));
    const custom = within(screen.getByTestId('vobiz-paste-app-custom'));
    expect(custom.getByLabelText('Hangup URL (method GET)')).toHaveValue('No URL yet');
    expect(custom.getByRole('button', { name: 'Copy the Hangup URL of legacy-app' })).toBeDisabled();
  });
});

describe('import and check', () => {
  it('imports from Vobiz and says how many were read and how many are new', async () => {
    mutation('ImportTelephonyApps').mockResolvedValueOnce({ data: { importTelephonyApps: { imported: 4, created: 1 } } }).mockResolvedValueOnce({});
    draw();
    fireEvent.click(await screen.findByRole('button', { name: 'Import from Vobiz' }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Read 4 applications from Vobiz, 1 of them new.'));
    fireEvent.click(screen.getByRole('button', { name: 'Import from Vobiz' }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenLastCalledWith('Read 0 applications from Vobiz, 0 of them new.'));
  });

  it('says why an import failed', async () => {
    mutation('ImportTelephonyApps').mockRejectedValueOnce(new Error('Vobiz refused the key'));
    draw();
    fireEvent.click(await screen.findByRole('button', { name: 'Import from Vobiz' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Vobiz refused the key'));
  });

  it('checks every pushed application, and says why a check failed', async () => {
    draw();
    fireEvent.click(await screen.findByRole('button', { name: 'Check' }));
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('Every pushed application was read back from Vobiz.'));
    mutation('CheckTelephonyApps').mockRejectedValueOnce(new Error('Vobiz timed out'));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Vobiz timed out'));
  });

  it('locks both buttons while one runs', async () => {
    ops.mutLoading.CheckTelephonyApps = true;
    draw();
    expect(await screen.findByRole('button', { name: 'Import from Vobiz' })).toBeDisabled();
  });
});

describe('row actions', () => {
  it('offers only Edit for a purpose not saved yet, and opens the drawer', async () => {
    draw();
    fireEvent.click(await screen.findByRole('button', { name: 'Actions for duncit-staging-inbound_support' }));
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual(['Edit']);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(await screen.findByRole('heading', { name: 'Edit application' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('vobiz-app-form')).not.toBeInTheDocument());
  });
});
