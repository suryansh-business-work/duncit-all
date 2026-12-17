import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import AddDeviceForm from './add-device.form';

const mount = (busy = false) => {
  const onSubmit = vi.fn(async () => undefined);
  render(
    <>
      <AddDeviceForm formId="add-device-spec" busy={busy} onSubmit={onSubmit} />
      <button type="submit" form="add-device-spec">
        Send
      </button>
    </>,
  );
  return onSubmit;
};

describe('AddDeviceForm', () => {
  it('opens on a counter tablet named after its job, and sends it as it is', async () => {
    const onSubmit = mount();
    expect(screen.getByRole('radio', { name: /Counter/ })).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ role: 'REGISTER', name: 'Counter' }, expect.anything());
  });

  it('renames an untouched name after the new job, but never a typed one', () => {
    mount();
    fireEvent.click(screen.getByRole('radio', { name: /Processor/ }));
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Processor');
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'Back office' } });
    fireEvent.click(screen.getByRole('radio', { name: /Manager/ }));
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Back office');
  });

  it('refuses a name over 60 characters', async () => {
    const onSubmit = mount();
    fireEvent.change(screen.getByLabelText(/^Name/), { target: { value: 'y'.repeat(61) } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Use at most 60 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('locks its fields while the code is being asked for', () => {
    mount(true);
    expect(screen.getByLabelText(/^Name/)).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Kitchen/ })).toBeDisabled();
  });
});
