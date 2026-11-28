import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../__tests__/testkit';
import { NoteForm } from '.';

const renderNote = (required: boolean, onSubmit = vi.fn().mockResolvedValue(true)) => {
  renderWithProviders(<NoteForm label="Reason" required={required} submitLabel="Hold" testId="note" onSubmit={onSubmit} onCancel={vi.fn()} />);
  return onSubmit;
};

describe('NoteForm', () => {
  it('refuses a required note that is empty or shorter than three characters', async () => {
    const onSubmit = renderNote(true);
    fireEvent.click(screen.getByTestId('note-submit'));
    expect(await screen.findByText('Write at least 3 characters')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('note-note'), { target: { value: ' ab ' } });
    fireEvent.click(screen.getByTestId('note-submit'));
    await waitFor(() => expect(screen.getByText('Write at least 3 characters')).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends a required note trimmed', async () => {
    const onSubmit = renderNote(true);
    fireEvent.change(screen.getByTestId('note-note'), { target: { value: '  Bank proof is blurred  ' } });
    fireEvent.click(screen.getByTestId('note-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith('Bank proof is blurred'));
  });

  it('lets an optional note go empty', async () => {
    const onSubmit = renderNote(false);
    fireEvent.click(screen.getByTestId('note-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(''));
  });

  it('refuses a note longer than the limit even when optional', async () => {
    const onSubmit = renderNote(false);
    const input = screen.getByTestId('note-note');
    // maxLength stops typing, not a pasted value set straight on the field.
    fireEvent.change(input, { target: { value: 'x'.repeat(501) } });
    fireEvent.click(screen.getByTestId('note-submit'));
    expect(await screen.findByText('Must be at most 500 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
