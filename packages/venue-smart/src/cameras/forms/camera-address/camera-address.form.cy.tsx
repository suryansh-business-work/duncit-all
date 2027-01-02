import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CameraAddressForm from './camera-address.form';

const RECORDER = { kind: 'NVR_CHANNEL', purpose: 'TABLES', network: { host: '192.168.1.20', port: 554, path: '/ch1', channel: 3 } } as const;

describe('CameraAddressForm', () => {
  it('opens on the saved address and sends the new one', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<CameraAddressForm camera={RECORDER} busy={false} onSubmit={onSubmit} />);
    expect(screen.getByText(/Its counting line, table zones and past counts stay/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Camera address/)).toHaveValue('192.168.1.20');
    expect(screen.getByLabelText(/Channel/)).toHaveValue('3');
    fireEvent.change(screen.getByLabelText(/Camera address/), { target: { value: '192.168.1.44' } });
    fireEvent.click(screen.getByTestId('camera-address-save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ host: '192.168.1.44', port: '554', path: '/ch1', channel: '3' }), expect.anything());
  });

  it('refuses an address outside the venue network and sends nothing', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<CameraAddressForm camera={RECORDER} busy={false} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/Camera address/), { target: { value: '8.8.8.8' } });
    fireEvent.click(screen.getByTestId('camera-address-save'));
    expect(await screen.findByText('Use the camera address on your venue network, e.g. 192.168.1.20')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('ends with Cancel and Save in a dialog', () => {
    const onCancel = vi.fn();
    render(<CameraAddressForm camera={RECORDER} busy={false} onSubmit={vi.fn(async () => undefined)} onCancel={onCancel} />);
    expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('is locked while a change is with the server', () => {
    render(<CameraAddressForm camera={RECORDER} busy onSubmit={vi.fn(async () => undefined)} />);
    expect(screen.getByTestId('camera-address-save')).toBeDisabled();
  });
});
