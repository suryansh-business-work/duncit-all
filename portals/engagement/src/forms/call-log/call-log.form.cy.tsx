import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { CallLogForm } from '.';

const pick = async (name: string) => {
  fireEvent.mouseDown(screen.getByRole('combobox'));
  fireEvent.click(await screen.findByRole('option', { name }));
};

describe('CallLogForm', () => {
  it('offers every outcome and saves the call as numbers and trimmed notes', async () => {
    const onSubmit = vi.fn().mockResolvedValue(true);
    render(<CallLogForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    fireEvent.mouseDown(screen.getByRole('combobox'));
    expect(within(await screen.findByRole('listbox')).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Connected',
      'No answer',
      'Busy',
      'Asked to call back',
      'Not interested',
      'Wrong number',
    ]);
    fireEvent.click(screen.getByRole('option', { name: 'Connected' }));
    fireEvent.change(screen.getByTestId('call-log-minutes'), { target: { value: ' 12 ' } });
    fireEvent.change(screen.getByTestId('call-log-notes'), { target: { value: '  Will host in January ' } });
    fireEvent.click(screen.getByTestId('call-log-save'));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ outcome: 'CONNECTED', minutes: 12, notes: 'Will host in January' }, expect.anything())
    );
  });

  it('refuses minutes that are not whole, or past ten hours, and says how', async () => {
    const onSubmit = vi.fn();
    render(<CallLogForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    await pick('Busy');
    fireEvent.change(screen.getByTestId('call-log-minutes'), { target: { value: '1.5' } });
    fireEvent.click(screen.getByTestId('call-log-save'));
    expect(await screen.findByText('Enter whole minutes from 0 to 600')).toBeInTheDocument();
    fireEvent.change(screen.getByTestId('call-log-minutes'), { target: { value: '601' } });
    fireEvent.click(screen.getByTestId('call-log-save'));
    await waitFor(() => expect(screen.getByText('Enter whole minutes from 0 to 600')).toBeInTheDocument());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('refuses notes past 1000 characters', async () => {
    const onSubmit = vi.fn();
    render(<CallLogForm onSubmit={onSubmit} onCancel={vi.fn()} />);
    await pick('Busy');
    fireEvent.change(screen.getByTestId('call-log-notes'), { target: { value: 'x'.repeat(1001) } });
    fireEvent.click(screen.getByTestId('call-log-save'));
    expect(await screen.findByText('Keep the notes under 1000 characters')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('cancels without saving', () => {
    const onCancel = vi.fn();
    const onSubmit = vi.fn();
    render(<CallLogForm onSubmit={onSubmit} onCancel={onCancel} />);
    fireEvent.click(screen.getByTestId('call-log-cancel'));
    expect(onCancel).toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
