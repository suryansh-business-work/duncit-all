/** The reason step on its own: a reason is required, trimmed, and kept within the server bound. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ReasonForm from './reason.form';

const mount = () => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<ReasonForm body="The bill closes." submitLabel="Void" testId="void" onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel };
};

describe('ReasonForm', () => {
  it('needs a reason and hands it on trimmed', async () => {
    const { onSubmit } = mount();
    expect(screen.getByText('The bill closes.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: '   ' } });
    fireEvent.click(screen.getByTestId('void-submit'));
    expect(await screen.findByText('Write a reason')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: ' Guest left ' } });
    fireEvent.click(screen.getByTestId('void-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({ reason: 'Guest left' }, expect.anything());
  });

  it('refuses a reason longer than the server keeps, and Cancel leaves', async () => {
    const { onSubmit, onCancel } = mount();
    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'x'.repeat(201) } });
    fireEvent.click(screen.getByTestId('void-submit'));
    expect(await screen.findByText('Keep it under 200 characters')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('void-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
