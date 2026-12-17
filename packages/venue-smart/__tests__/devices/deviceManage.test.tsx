import { describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { m, sentAs, serverError, type SentOperation } from '../common/floor';
import { device, devicesAnswer, mountDevices as mount } from './deviceFixtures';

describe('Devices tool: one device', () => {
  const openDevice = async (answers: Record<string, unknown>, sent: SentOperation[] = []) => {
    mount({ sent, answers: { VenueSmartDevices: devicesAnswer(), ...answers } as Record<string, Record<string, unknown>> });
    fireEvent.click(await screen.findByTestId('device-d-1'));
    return screen.getByTestId('device-dialog');
  };

  it('renames it with the name trimmed, then closes and reads the list again', async () => {
    const sent: SentOperation[] = [];
    const dialog = await openDevice({ RenameVenueSmartDevice: m({ renameVenueDevice: device({ name: 'Till' }) }) }, sent);
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: ' Till ' } });
    fireEvent.click(within(dialog).getByTestId('device-rename'));
    await waitFor(() => expect(screen.queryByTestId('device-dialog')).toBeNull());
    expect(sentAs(sent, 'RenameVenueSmartDevice')).toEqual([{ device_id: 'd-1', name: 'Till' }]);
    await waitFor(() => expect(sentAs(sent, 'VenueSmartDevices')).toHaveLength(2));
  });

  it('refuses a name over 60 characters', async () => {
    const sent: SentOperation[] = [];
    const dialog = await openDevice({}, sent);
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'x'.repeat(61) } });
    fireEvent.click(within(dialog).getByTestId('device-rename'));
    expect(await within(dialog).findByText('Use at most 60 characters')).toBeInTheDocument();
    expect(sentAs(sent, 'RenameVenueSmartDevice')).toHaveLength(0);
  });

  it('changes its job at once', async () => {
    const sent: SentOperation[] = [];
    const dialog = await openDevice({ SetVenueSmartDeviceRole: m({ setVenueDeviceRole: device({ role: 'MANAGER' }) }) }, sent);
    expect(within(dialog).getByRole('radio', { name: /Counter/ })).toBeChecked();
    fireEvent.click(within(dialog).getByRole('radio', { name: /Manager/ }));
    await waitFor(() => expect(sentAs(sent, 'SetVenueSmartDeviceRole')).toEqual([{ device_id: 'd-1', role: 'MANAGER' }]));
    await waitFor(() => expect(screen.queryByTestId('device-dialog')).toBeNull());
  });

  it('stays open with the reason when a change is refused', async () => {
    const dialog = await openDevice({ SetVenueSmartDeviceRole: serverError('FORBIDDEN', 'Not allowed') });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Kitchen/ }));
    expect(await within(dialog).findByTestId('device-error')).toHaveTextContent('Not allowed');
    expect(screen.getByTestId('device-dialog')).toBeInTheDocument();
  });

  it('removes it only after the owner confirms', async () => {
    const sent: SentOperation[] = [];
    await openDevice({ RevokeVenueSmartDevice: m({ revokeVenueDevice: { id: 'd-1' } }) }, sent);
    fireEvent.click(screen.getByTestId('device-remove'));
    const ask = await screen.findByRole('dialog', { name: 'Remove Counter tablet?' });
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Remove Counter tablet?' })).toBeNull());
    expect(sentAs(sent, 'RevokeVenueSmartDevice')).toHaveLength(0);
    fireEvent.click(screen.getByTestId('device-remove'));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Remove Counter tablet?' })).getByRole('button', { name: 'Remove this device' }));
    await waitFor(() => expect(sentAs(sent, 'RevokeVenueSmartDevice')).toEqual([{ device_id: 'd-1' }]));
    await waitFor(() => expect(screen.queryByTestId('device-dialog')).toBeNull());
  });

  it('closes on Close without changing anything', async () => {
    const sent: SentOperation[] = [];
    await openDevice({}, sent);
    fireEvent.click(screen.getByTestId('device-close'));
    await waitFor(() => expect(screen.queryByTestId('device-dialog')).toBeNull());
    expect(sent.filter((op) => op.name !== 'VenueSmartDevices' && op.name !== 'PublicFeatureFlags' && op.name !== 'PublicAppSettings')).toEqual([]);
  });
});
