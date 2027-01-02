import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CameraNameForm from './camera-name.form';

describe('CameraNameForm', () => {
  it('opens on the current name and sends the new one', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<CameraNameForm name="Front door" busy={false} onSubmit={onSubmit} />);
    expect(screen.getByLabelText(/Camera name/)).toHaveValue('Front door');
    fireEvent.change(screen.getByLabelText(/Camera name/), { target: { value: 'Back door' } });
    fireEvent.click(screen.getByTestId('camera-rename'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Back door' }, expect.anything());
  });

  it('refuses a blank name and sends nothing', async () => {
    const onSubmit = vi.fn(async () => undefined);
    render(<CameraNameForm name="Front door" busy={false} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByLabelText(/Camera name/), { target: { value: '   ' } });
    fireEvent.click(screen.getByTestId('camera-rename'));
    expect(await screen.findByText('Give the camera a name')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('ends with Cancel and Save in a dialog', async () => {
    const onSubmit = vi.fn(async () => undefined);
    const onCancel = vi.fn();
    render(<CameraNameForm name="Front door" busy={false} onSubmit={onSubmit} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });

  it('is locked while a rename is with the server', () => {
    render(<CameraNameForm name="Front door" busy onSubmit={vi.fn(async () => undefined)} />);
    expect(screen.getByLabelText(/Camera name/)).toBeDisabled();
    expect(screen.getByTestId('camera-rename')).toBeDisabled();
  });
});
