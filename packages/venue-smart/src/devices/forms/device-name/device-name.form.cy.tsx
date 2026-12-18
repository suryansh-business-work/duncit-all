import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import DeviceNameForm from './device-name.form';

describe('DeviceNameForm', () => {
  it('opens on the current name and sends the new one', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<DeviceNameForm name="Counter tablet" busy={false} onSubmit={onSubmit} />);
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Counter tablet');
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Till 2' } });
    fireEvent.click(screen.getByTestId('device-rename'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Till 2' }, expect.anything());
  });

  it('refuses a blank name', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<DeviceNameForm name="Counter tablet" busy={false} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: '  ' } });
    fireEvent.click(screen.getByTestId('device-rename'));
    expect(await screen.findByText('Give the device a name')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('is locked while a change is with the server', () => {
    render(<DeviceNameForm name="Counter tablet" busy onSubmit={vi.fn(async () => undefined)} />);
    expect(screen.getByLabelText(/^Name/)).toBeDisabled();
    expect(screen.getByTestId('device-rename')).toBeDisabled();
  });
});
