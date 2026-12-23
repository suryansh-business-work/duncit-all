import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../testkit';

const m = vi.hoisted(() => ({
  senders: undefined as unknown,
  loading: false,
  error: undefined as unknown,
  lastOptions: undefined as { skip?: boolean } | undefined,
  add: vi.fn(),
  adding: false,
  notify: vi.fn(),
}));
vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: (_doc: unknown, opts: { skip?: boolean }) => {
    m.lastOptions = opts;
    if (opts.skip) return { data: undefined, loading: false };
    return { data: m.senders === undefined ? undefined : { emailWarmupSmtpSenders: m.senders }, loading: m.loading, error: m.error };
  },
  useMutation: () => [m.add, { loading: m.adding }],
}));
vi.mock('@duncit/dialogs', async (io) => ({ ...(await io<typeof import('@duncit/dialogs')>()), notify: m.notify }));

import AddSmtpDialog from '../../src/pages/email-warmup/add-smtp';

const SENDERS = [
  { id: 'p1', name: 'Duncit', from_address: 'no-reply@duncit.test' },
  { id: 'p2', name: 'Billing', from_address: 'billing@duncit.test' },
];
const handlers = { onClose: vi.fn(), onAdded: vi.fn() };
const mount = (open = true) => renderWithProviders(<AddSmtpDialog open={open} {...handlers} />);
const pickAndAdd = async () => {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: /Email sender/ }));
  fireEvent.click(await screen.findByRole('option', { name: 'Billing (billing@duncit.test)' }));
  fireEvent.click(screen.getByTestId('warmup-smtp-submit'));
};

beforeEach(() => {
  m.senders = SENDERS;
  m.loading = false;
  m.error = undefined;
  m.adding = false;
  m.add.mockReset().mockResolvedValue({});
  m.notify.mockReset();
  handlers.onClose.mockReset();
  handlers.onAdded.mockReset();
});

describe('AddSmtpDialog', () => {
  it('does not ask for the senders while it is closed', () => {
    mount(false);
    expect(m.lastOptions).toMatchObject({ skip: true });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a spinner until the senders arrive, then the server error if they cannot be read', () => {
    m.senders = undefined;
    m.loading = true;
    const { unmount } = mount();
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();

    m.loading = false;
    m.error = new Error('Senders unavailable');
    mount();
    expect(screen.getByText('Senders unavailable')).toBeInTheDocument();
  });

  it('explains that there is no sender to add', () => {
    m.senders = [];
    mount();
    expect(screen.getByText('There is no active email sender in Tech › Environment.')).toBeInTheDocument();
    expect(screen.queryByTestId('warmup-smtp-submit')).not.toBeInTheDocument();
  });

  it('adds the picked sender, then refreshes the list and closes', async () => {
    mount();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Add an SMTP sender')).toBeInTheDocument();
    await pickAndAdd();
    await waitFor(() => expect(m.add).toHaveBeenCalledWith({ variables: { provider_id: 'p2' } }));
    await waitFor(() => expect(handlers.onClose).toHaveBeenCalled());
    expect(m.notify).toHaveBeenCalledWith('The SMTP sender was added. Switch its warm-up on when you are ready.', 'success');
    expect(handlers.onAdded).toHaveBeenCalledTimes(1);
  });

  it('keeps the dialog open and reports a refused sender', async () => {
    m.add.mockRejectedValue(new Error('This address is already in the pool as a Gmail mailbox.'));
    mount();
    await pickAndAdd();
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('This address is already in the pool as a Gmail mailbox.', 'error'));
    expect(handlers.onAdded).not.toHaveBeenCalled();
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  it('closes on Cancel without adding anything', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
    expect(m.add).not.toHaveBeenCalled();
  });
});
