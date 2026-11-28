import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../../__tests__/testkit';
import { LeaveNoteForm } from '.';

const renderForm = (required: boolean, onSubmit = vi.fn().mockResolvedValue(true), onCancel = vi.fn()) => {
  renderWithProviders(<LeaveNoteForm required={required} label="Reason" submitLabel="Decline" destructive={required} onCancel={onCancel} onSubmit={onSubmit} />);
  return { onSubmit, onCancel };
};

describe('LeaveNoteForm', () => {
  it('asks for a reason before declining and sends it trimmed', async () => {
    const { onSubmit } = renderForm(true);
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId('leave-note-input'), { target: { value: '  Clashes with the launch week  ' } });
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Clashes with the launch week'));
  });

  it('refuses a two-letter reason when one is required', async () => {
    const { onSubmit } = renderForm(true);
    fireEvent.change(screen.getByTestId('leave-note-input'), { target: { value: 'no' } });
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends null when an optional note is left empty or blank', async () => {
    const { onSubmit } = renderForm(false);
    fireEvent.change(screen.getByTestId('leave-note-input'), { target: { value: '   ' } });
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(null));
  });

  it('refuses a note longer than the limit', async () => {
    const { onSubmit } = renderForm(false);
    fireEvent.change(screen.getByTestId('leave-note-input'), { target: { value: 'x'.repeat(501) } });
    fireEvent.click(screen.getByTestId('leave-note-submit'));
    expect(await screen.findByText('Must be at most 500 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('goes back without sending anything', () => {
    const { onSubmit, onCancel } = renderForm(false);
    fireEvent.click(screen.getByTestId('leave-note-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
