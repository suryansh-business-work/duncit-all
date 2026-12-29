import '@testing-library/jest-dom/vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SmsPreferencePage from '../SmsPreferencePage';

const h = vi.hoisted(() => ({
  state: {} as Record<string, unknown>,
  warn: vi.fn(),
}));

// The sheet's own hook and card are tested beside them.
vi.mock('../../account-page/comm-preference', () => ({
  useCommPreference: () => h.state,
  AuthMessagesCard: () => <div data-testid="auth-card" />,
}));
vi.mock('../../../components/AddContactPrompt', () => ({
  default: (p: { channel: string; testId: string; onAdded: () => void }) => (
    <button type="button" data-testid={p.testId} data-channel={p.channel} onClick={p.onAdded} />
  ),
}));
vi.mock('@duncit/logs', async (orig) => {
  const actual = await orig<typeof import('@duncit/logs')>();
  return { ...actual, logs: { ...actual.logs, mWeb: { ...actual.logs.mWeb, warn: h.warn } } };
});

const sheet = (reachable: boolean, over: Record<string, unknown> = {}) => {
  const refetch = vi.fn().mockResolvedValue(undefined);
  h.state = {
    loading: false,
    loadFailed: false,
    preference: { channels: [{ channel: 'SMS', reachable, destination: reachable ? '+91 9876543210' : '' }] },
    refetch,
    ...over,
  };
  return refetch;
};

beforeEach(() => vi.clearAllMocks());

describe('SmsPreferencePage', () => {
  it('offers to add a number to an account no text can reach, and re-reads after', () => {
    const refetch = sheet(false);
    render(<SmsPreferencePage />);
    const add = screen.getByTestId('sms-preference-add-number');
    expect(add).toHaveAttribute('data-channel', 'PHONE');
    fireEvent.click(add);
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('logs a failed re-read', async () => {
    const refetch = sheet(false);
    refetch.mockRejectedValue(new Error('offline'));
    render(<SmsPreferencePage />);
    fireEvent.click(screen.getByTestId('sms-preference-add-number'));
    await waitFor(() => expect(h.warn).toHaveBeenCalledWith('SmsPreferencePage', 'refetch', expect.anything()));
  });

  it('asks nothing of an account a text already reaches', () => {
    sheet(true);
    render(<SmsPreferencePage />);
    expect(screen.getByTestId('sms-preference-page')).toHaveTextContent('+91 9876543210');
    expect(screen.queryByTestId('sms-preference-add-number')).not.toBeInTheDocument();
  });

  it('shows the load and error states', () => {
    sheet(true, { loading: true, preference: null });
    const view = render(<SmsPreferencePage />);
    expect(screen.getByTestId('sms-preference-loading')).toBeInTheDocument();
    view.unmount();
    sheet(true, { loadFailed: true, preference: null });
    render(<SmsPreferencePage />);
    expect(screen.getByTestId('sms-preference-error')).toBeInTheDocument();
  });
});
