/**
 * Environment › Vobiz › Numbers: every number on the account and the
 * application it answers with. Attach and Detach both change the live carrier,
 * so each one asks first and only then sends confirm: true.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { mutation, ops, resetOps } from '../mocks/ops';
import { AI, CRM, SUPPORT, appsView, makeNumber } from '../mocks/vobiz.mock';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('@duncit/table', async (io) => ({ ...(await io<typeof import('@duncit/table')>()), DuncitTable: (await import('../mocks/vobiz-table')).VobizTable }));

import NumbersPanel from '../../src/pages/environment/vobiz/numbers';

const FREE = makeNumber('+911100000001');
const ON_CRM = makeNumber('+911100000002', { remote_app_id: 'vz-crm_calls', app_id: 'app-crm_calls', app_name: 'duncit-staging-crm_calls' });
const ON_OTHER = makeNumber('+911100000003', { remote_app_id: 'vz-elsewhere' });

const seed = (numbers = [FREE, ON_CRM, ON_OTHER], apps = [CRM, SUPPORT, AI]) => {
  ops.q.TelephonyNumbers = { data: { telephonyNumbers: numbers } };
  ops.q.TelephonyApps = { data: { telephonyApps: appsView(apps) } };
};
const draw = () => renderWithProviders(<NumbersPanel />);
const cell = (number: string, col: string) => screen.getByTestId(`row-${number}`).querySelector(`[data-col="${col}"]`);
const openAction = async (number: string, action: string) => {
  fireEvent.click(await screen.findByRole('button', { name: `Actions for ${number}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
};

beforeEach(() => {
  resetOps();
  ops.confirm.mockResolvedValue(true);
  seed();
});

describe('the numbers list', () => {
  it('shows each number and the application it answers with', async () => {
    draw();
    await screen.findByTestId(`row-${FREE.number}`);
    expect(cell(FREE.number, 'number')).toHaveAttribute('data-value', FREE.number);
    expect(cell(FREE.number, 'app_name')).toHaveAttribute('data-value', 'Not attached');
    expect(cell(ON_CRM.number, 'app_name')).toHaveAttribute('data-value', 'duncit-staging-crm_calls');
    expect(cell(ON_OTHER.number, 'app_name')).toHaveAttribute('data-value', 'vz-elsewhere');
  });

  it('shows the loading, empty and error states', async () => {
    ops.q.TelephonyNumbers = { loading: true };
    const first = draw();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    first.unmount();
    seed([]);
    const second = draw();
    expect(await screen.findByText('No numbers on the Vobiz account.')).toBeInTheDocument();
    second.unmount();
    ops.q.TelephonyNumbers = { error: new Error('Vobiz is not configured') };
    draw();
    expect(screen.getByText('Vobiz is not configured')).toBeInTheDocument();
  });

  it('cannot detach a number that answers with nothing', async () => {
    draw();
    fireEvent.click(await screen.findByRole('button', { name: `Actions for ${FREE.number}` }));
    expect(screen.getByRole('menuitem', { name: 'Detach' })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('detach', () => {
  it('asks first, then detaches with confirm: true', async () => {
    draw();
    await openAction(ON_CRM.number, 'Detach');
    await waitFor(() => expect(mutation('DetachTelephonyNumber')).toHaveBeenCalledWith({ variables: { number: ON_CRM.number, confirm: true } }));
    expect(ops.confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: `Detach ${ON_CRM.number}?`,
        message: `${ON_CRM.number} stops being answered by duncit-staging-crm_calls. The number stays on the Vobiz account.`,
        destructive: true,
      })
    );
    expect(ops.notifySuccess).toHaveBeenCalledWith(`${ON_CRM.number} detached.`);
  });

  it('changes nothing when the confirm is declined, and says why a detach failed', async () => {
    ops.confirm.mockResolvedValueOnce(false);
    draw();
    await openAction(ON_CRM.number, 'Detach');
    await waitFor(() => expect(ops.confirm).toHaveBeenCalled());
    expect(mutation('DetachTelephonyNumber')).not.toHaveBeenCalled();
    mutation('DetachTelephonyNumber').mockRejectedValueOnce(new Error('Vobiz refused'));
    await openAction(ON_CRM.number, 'Detach');
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('Vobiz refused'));
  });
});

describe('attach', () => {
  it('offers only pushed applications and attaches with confirm: true after the warning', async () => {
    draw();
    await openAction(FREE.number, 'Attach to an application');
    const dialog = await screen.findByRole('dialog', { name: `Attach ${FREE.number}` });
    expect(within(dialog).getByText(`Calls to ${FREE.number} will be answered by the chosen application from now on.`)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Attach' }));
    expect(await within(dialog).findByText('Pick an application')).toBeInTheDocument();
    expect(mutation('AttachTelephonyNumber')).not.toHaveBeenCalled();
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /Application/ }));
    const options = await screen.findAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['CRM calls: duncit-staging-crm_calls', 'AI calls: duncit-staging-ai_calls']);
    fireEvent.click(options[1]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Attach' }));
    await waitFor(() => expect(mutation('AttachTelephonyNumber')).toHaveBeenCalledWith({ variables: { number: FREE.number, app_id: 'app-ai_calls', confirm: true } }));
    expect(ops.notifySuccess).toHaveBeenCalledWith(`${FREE.number} attached.`);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('shows why the carrier refused, and cancels without attaching', async () => {
    mutation('AttachTelephonyNumber').mockRejectedValueOnce(new Error('The number is suspended'));
    draw();
    await openAction(FREE.number, 'Attach to an application');
    const dialog = await screen.findByRole('dialog');
    fireEvent.mouseDown(within(dialog).getByRole('combobox', { name: /Application/ }));
    fireEvent.click((await screen.findAllByRole('option'))[0]);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Attach' }));
    expect(await within(dialog).findByText('The number is suspended')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('says to push an application first when none is on Vobiz', async () => {
    seed(undefined, [SUPPORT]);
    draw();
    await openAction(FREE.number, 'Attach to an application');
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('No application is on Vobiz yet. Push one first.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Attach' })).toBeDisabled();
  });

  it('works before the applications have loaded', async () => {
    ops.q.TelephonyApps = { loading: true };
    draw();
    await openAction(FREE.number, 'Attach to an application');
    expect(await screen.findByText('No application is on Vobiz yet. Push one first.')).toBeInTheDocument();
  });
});
