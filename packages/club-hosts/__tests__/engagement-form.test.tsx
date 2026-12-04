import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import HostEngagementForm from '../src/detail/host-engagement';

const statuses = [
  { key: 'NOT_CONTACTED', label: 'Not Contacted', is_active: true },
  { key: 'PARKED', label: 'Parked', is_active: false },
];

describe('HostEngagementForm', () => {
  it('keeps a switched-off status the host is filed under, marked as no longer offered, and says when it changed', () => {
    render(
      <HostEngagementForm
        statuses={statuses}
        value={{ status_key: 'PARKED', note: 'On a break' }}
        updatedAt="2026-11-22T10:00:00.000Z"
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Parked (no longer offered)');
    expect(screen.getByText(/^Last updated /)).toBeInTheDocument();
    expect(screen.getByTestId('club-host-engagement-save')).toBeDisabled();
  });

  it('says Saving… while the save is on its way', async () => {
    let finish: () => void = () => undefined;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    render(<HostEngagementForm statuses={statuses} value={{ status_key: 'NOT_CONTACTED', note: '' }} onSubmit={onSubmit} />);
    expect(screen.queryByText(/^Last updated /)).toBeNull();
    fireEvent.change(screen.getByTestId('club-host-engagement-note'), { target: { value: 'Called' } });
    fireEvent.click(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByText('Saving…')).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith({ status_key: 'NOT_CONTACTED', note: 'Called' });
    finish();
    expect(await screen.findByText('Save status')).toBeInTheDocument();
  });

  it('shows a refusal that is not an Error as text', async () => {
    // A GraphQL client can reject with a plain value; the form must still say something.
    const reason: unknown = 'Server unavailable';
    const onSubmit = vi.fn(() => Promise.reject(reason));
    render(<HostEngagementForm statuses={statuses} value={{ status_key: 'NOT_CONTACTED', note: '' }} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('club-host-engagement-note'), { target: { value: 'Called' } });
    fireEvent.click(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByText('Server unavailable')).toBeInTheDocument();
  });

  it('refuses a note over the limit before sending anything', async () => {
    const onSubmit = vi.fn();
    render(<HostEngagementForm statuses={statuses} value={{ status_key: 'NOT_CONTACTED', note: '' }} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByTestId('club-host-engagement-note'), { target: { value: 'x'.repeat(1001) } });
    fireEvent.click(screen.getByTestId('club-host-engagement-save'));
    expect(await screen.findByText('Keep the note to 1000 characters.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
