/**
 * Environment › Vobiz › Applications: Test shows each check of an application.
 * A push changes the carrier, so it always asks first with the live field diff, warns in red on production and
 * refuses when the server says the push may not go; only the confirm sends
 * confirm: true.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { BASE, CRM, appsView } from '../mocks/vobiz.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/vobiz-table')).VobizTable }));

import AppsPanel from '../../src/pages/environment/vobiz/apps';

const draw = () => renderWithProviders(<AppsPanel />);
const openAction = async (name: string, action: string) => {
  fireEvent.click(await screen.findByRole('button', { name: `Actions for ${name}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
};

beforeEach(() => {
  resetOps();
  ops.q.TelephonyApps = { data: { telephonyApps: appsView([CRM]) } };
});

describe('test', () => {
  it('tests an application and shows each check with its status and message', async () => {
    ops.q.TestTelephonyApp = {
      data: {
        testTelephonyApp: {
          ok: false,
          checks: [
            { name: 'answer', url: `${BASE}/a`, ok: true, status: 200, message: 'Refused an unsigned caller' },
            { name: 'hangup', url: `${BASE}/h`, ok: false, status: null, message: 'Connection refused' },
          ],
        },
      },
    };
    draw();
    await openAction('duncit-staging-crm_calls', 'Test');
    const dialog = await screen.findByRole('dialog', { name: 'Test duncit-staging-crm_calls' });
    expect(ops.queryVars.TestTelephonyApp).toEqual({ id: 'app-crm_calls' });
    expect(within(dialog).getByText('At least one check failed.')).toBeInTheDocument();
    const answer = within(screen.getByTestId('vobiz-check-answer'));
    expect(answer.getByText('OK')).toBeInTheDocument();
    expect(answer.getByText('HTTP 200')).toBeInTheDocument();
    expect(answer.getByText('Refused an unsigned caller')).toBeInTheDocument();
    const hangup = within(screen.getByTestId('vobiz-check-hangup'));
    expect(hangup.getByText('Failed')).toBeInTheDocument();
    expect(hangup.getByText('No response')).toBeInTheDocument();
    expect(hangup.getByText(`${BASE}/h`)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says when every check passed, while it runs, and when the test could not run', async () => {
    ops.q.TestTelephonyApp = { data: { testTelephonyApp: { ok: true, checks: [] } } };
    const { unmount } = draw();
    await openAction('duncit-staging-crm_calls', 'Test');
    expect(await screen.findByText('Every check passed.')).toBeInTheDocument();
    unmount();
    ops.q.TestTelephonyApp = { loading: true };
    const second = draw();
    await openAction('duncit-staging-crm_calls', 'Test');
    expect(await screen.findByRole('progressbar', { name: 'Checking each URL' })).toBeInTheDocument();
    second.unmount();
    ops.q.TestTelephonyApp = { error: new Error('Not allowed') };
    draw();
    await openAction('duncit-staging-crm_calls', 'Test');
    expect(await screen.findByText('Not allowed')).toBeInTheDocument();
  });
});

describe('push', () => {
  const preview = (over = {}) => ({
    data: {
      previewTelephonyApp: {
        env: 'production',
        creates: false,
        problem: null,
        production_warning: false,
        changes: [{ field: 'answer_url', local: `${BASE}/new`, remote: `${BASE}/old` }],
        ...over,
      },
    },
  });

  it('shows the field diff first and pushes only on confirm, with confirm: true', async () => {
    ops.q.PreviewTelephonyApp = preview();
    draw();
    await openAction('duncit-staging-crm_calls', 'Push to Vobiz');
    const dialog = await screen.findByRole('dialog', { name: 'Push duncit-staging-crm_calls to Vobiz?' });
    expect(ops.queryVars.PreviewTelephonyApp).toEqual({ id: 'app-crm_calls' });
    expect(mutation('PushTelephonyApp')).not.toHaveBeenCalled();
    const changes = within(within(dialog).getByRole('list', { name: 'Fields that change' }));
    expect(changes.getByText('answer_url')).toBeInTheDocument();
    expect(changes.getByText(`On Vobiz now: ${BASE}/old`)).toBeInTheDocument();
    expect(changes.getByText(`New: ${BASE}/new`)).toBeInTheDocument();
    const push = within(dialog).getByRole('button', { name: 'Push' });
    expect(push).not.toHaveClass('MuiButton-colorError');
    fireEvent.click(push);
    await waitFor(() => expect(mutation('PushTelephonyApp')).toHaveBeenCalledWith({ variables: { id: 'app-crm_calls', confirm: true } }));
    expect(ops.notifySuccess).toHaveBeenCalledWith('duncit-staging-crm_calls pushed to Vobiz.');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('warns in red that production changes the live carrier, and says when the push creates the app', async () => {
    ops.q.PreviewTelephonyApp = preview({ production_warning: true, creates: true, changes: [{ field: 'name', local: 'duncit-production-crm_calls', remote: '' }] });
    draw();
    await openAction('duncit-staging-crm_calls', 'Push to Vobiz');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/This changes the live production carrier/)).toBeInTheDocument();
    expect(within(dialog).getByText('The application does not exist on Vobiz yet. Pushing creates it.')).toBeInTheDocument();
    expect(within(dialog).getByText('On Vobiz now: (empty)')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Push' })).toHaveClass('MuiButton-colorError');
  });

  it('blocks the push and says why when the server refuses it', async () => {
    ops.q.PreviewTelephonyApp = preview({ problem: 'The answer URL points at another host', changes: [{ field: 'hangup_url', local: '', remote: 'x' }] });
    draw();
    await openAction('duncit-staging-crm_calls', 'Push to Vobiz');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('This push cannot go: The answer URL points at another host')).toBeInTheDocument();
    expect(within(dialog).getByText('New: (empty)')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Push' })).toBeDisabled();
  });

  it('says when Vobiz already matches, keeps the dialog open on a refused push, and cancels', async () => {
    ops.q.PreviewTelephonyApp = preview({ changes: [] });
    mutation('PushTelephonyApp').mockRejectedValueOnce(new Error('Vobiz said no'));
    draw();
    await openAction('duncit-staging-crm_calls', 'Push to Vobiz');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Vobiz already matches. Nothing changes.')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Push' }));
    expect(await within(dialog).findByText('Vobiz said no')).toBeInTheDocument();
    expect(ops.notifySuccess).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('cannot push while the diff is read or when it could not be read', async () => {
    ops.q.PreviewTelephonyApp = { loading: true };
    const { unmount } = draw();
    await openAction('duncit-staging-crm_calls', 'Push to Vobiz');
    expect(await screen.findByRole('progressbar', { name: 'Reading the application on Vobiz' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Push' })).toBeDisabled();
    unmount();
    ops.q.PreviewTelephonyApp = { error: new Error('Vobiz unreachable') };
    draw();
    await openAction('duncit-staging-crm_calls', 'Push to Vobiz');
    expect(await screen.findByText('Vobiz unreachable')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Push' })).toBeDisabled();
  });
});
