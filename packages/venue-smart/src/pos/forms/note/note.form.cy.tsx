/** The kitchen note on its own: opens on the saved note, is trimmed and bounded, and may be emptied. */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import NoteForm from './note.form';

const mount = (initial = '') => {
  const onSubmit = vi.fn(async () => undefined);
  const onCancel = vi.fn();
  render(<NoteForm initial={initial} onSubmit={onSubmit} onCancel={onCancel} />);
  return { onSubmit, onCancel, box: screen.getByLabelText('Note for the kitchen') as HTMLInputElement };
};

describe('NoteForm', () => {
  it('opens on the saved note and hands the new one on trimmed, or empty to take it off', async () => {
    const { onSubmit, box } = mount('No onion');
    expect(box.value).toBe('No onion');
    fireEvent.change(box, { target: { value: '  Serve together ' } });
    fireEvent.click(screen.getByTestId('note-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({ note: 'Serve together' }, expect.anything()));
    fireEvent.change(box, { target: { value: '   ' } });
    await waitFor(() => expect((screen.getByTestId('note-submit') as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId('note-submit'));
    await waitFor(() => expect(onSubmit).toHaveBeenLastCalledWith({ note: '' }, expect.anything()));
  });

  it('refuses a note longer than the server keeps, and Cancel leaves', async () => {
    const { onSubmit, onCancel, box } = mount();
    expect(box.maxLength).toBe(300);
    fireEvent.change(box, { target: { value: 'x'.repeat(301) } });
    fireEvent.click(screen.getByTestId('note-submit'));
    expect(await screen.findByText('Keep it under 300 characters')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('note-cancel'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
