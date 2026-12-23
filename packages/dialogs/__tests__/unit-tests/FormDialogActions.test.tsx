import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { FormDialogActions } from '../../src/FormDialogActions';

describe('FormDialogActions', () => {
  it('shows the shared Cancel and Save words, cancels on click and submits its form with Save', () => {
    const onCancel = vi.fn();
    const onSubmit = vi.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <FormDialogActions onCancel={onCancel} />
      </form>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('uses the labels it is given', () => {
    render(<FormDialogActions onCancel={vi.fn()} submitLabel="Update status" cancelLabel="Keep as is" />);
    expect(screen.getByRole('button', { name: 'Update status' })).toHaveAttribute('type', 'submit');
    expect(screen.getByRole('button', { name: 'Keep as is' })).toBeEnabled();
  });

  it('disables both buttons while the form is being saved', () => {
    const onCancel = vi.fn();
    render(<FormDialogActions onCancel={onCancel} submitting />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(2);
    buttons.forEach((button) => expect(button).toBeDisabled());
    fireEvent.click(buttons[0]);
    expect(onCancel).not.toHaveBeenCalled();
  });
});
