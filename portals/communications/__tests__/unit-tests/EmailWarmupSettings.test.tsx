import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { WarmupSettingsValues } from '../../src/pages/email-warmup/settings/warmup-settings.types';
import { renderWithProviders } from '../testkit';

const m = vi.hoisted(() => ({
  settings: undefined as unknown,
  loading: false,
  error: undefined as unknown,
  save: vi.fn(),
  saving: false,
  regenerate: vi.fn(),
  confirm: vi.fn(),
  notify: vi.fn(),
}));
const opName = (doc: { definitions: Array<{ name?: { value: string } }> }) => doc.definitions[0].name?.value ?? '';
vi.mock('@apollo/client/react', async (io) => ({
  ...(await io<typeof import('@apollo/client/react')>()),
  useQuery: () => ({ data: m.settings === undefined ? undefined : { emailWarmupSettings: m.settings }, loading: m.loading, error: m.error }),
  useMutation: (doc: Parameters<typeof opName>[0]) =>
    opName(doc) === 'EmailWarmupUpdateSettings' ? [m.save, { loading: m.saving }] : [m.regenerate, { loading: false }],
}));
vi.mock('@duncit/dialogs', async (io) => ({
  ...(await io<typeof import('@duncit/dialogs')>()),
  notify: m.notify,
  useConfirm: () => m.confirm,
}));
// The form has its own spec beside it; here it only hands back what it was started with.
vi.mock('../../src/pages/email-warmup/settings/warmup-settings.form', () => ({
  default: (p: { initial: WarmupSettingsValues; busy: boolean; onSubmit: (v: WarmupSettingsValues) => void }) => (
    <button type="button" disabled={p.busy} onClick={() => p.onSubmit(p.initial)}>
      stub-save
    </button>
  ),
}));

import WarmupSettingsTab from '../../src/pages/email-warmup/settings';

const VALUES: WarmupSettingsValues = {
  start_per_day: 2,
  ramp_per_day: 1,
  max_per_day: 40,
  reply_rate: 30,
  weekdays_only: false,
  window_start: '09:00',
  window_end: '19:00',
  timezone: 'Asia/Kolkata',
  label_name: 'Duncit Warm-up',
  languages: ['en', 'hinglish'],
  pause_failure_rate: 3,
};

beforeEach(() => {
  m.settings = { ...VALUES, tag: 'K7Q2ZP', __typename: 'WarmupSettings' };
  m.loading = false;
  m.error = undefined;
  m.saving = false;
  m.save.mockReset().mockResolvedValue({});
  m.regenerate.mockReset().mockResolvedValue({});
  m.confirm.mockReset();
  m.notify.mockReset();
});

describe('Warm-up settings tab', () => {
  it('shows a spinner until the settings arrive, then the server error', () => {
    m.settings = undefined;
    m.loading = true;
    const { unmount } = renderWithProviders(<WarmupSettingsTab />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    m.loading = false;
    m.error = new Error('Settings unavailable');
    renderWithProviders(<WarmupSettingsTab />);
    expect(screen.getByText('Settings unavailable')).toBeInTheDocument();
  });

  it('shows the tag the pool finds its mail by', () => {
    renderWithProviders(<WarmupSettingsTab />);
    expect(screen.getByTestId('warmup-tag')).toHaveTextContent('K7Q2ZP');
  });

  it('saves only the schedule fields, never the tag or Apollo type name', async () => {
    renderWithProviders(<WarmupSettingsTab />);
    fireEvent.click(screen.getByRole('button', { name: 'stub-save' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Warm-up settings saved.', 'success'));
    expect(m.save).toHaveBeenCalledWith({ variables: { input: VALUES } });
  });

  it('reports a refused save and keeps the form busy while saving', async () => {
    m.save.mockRejectedValue(new Error('The daily maximum must be at least the starting number.'));
    renderWithProviders(<WarmupSettingsTab />);
    fireEvent.click(screen.getByRole('button', { name: 'stub-save' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('The daily maximum must be at least the starting number.', 'error'));

    m.saving = true;
    renderWithProviders(<WarmupSettingsTab />);
    expect(screen.getAllByRole('button', { name: 'stub-save' })[1]).toBeDisabled();
  });

  it('makes a new tag only after the operator confirms', async () => {
    m.confirm.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    renderWithProviders(<WarmupSettingsTab />);
    fireEvent.click(screen.getByRole('button', { name: 'New tag' }));
    await waitFor(() => expect(m.confirm).toHaveBeenCalledTimes(1));
    expect(m.confirm.mock.calls[0][0]).toMatchObject({ title: 'Make a new warm-up tag?' });
    expect(m.regenerate).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'New tag' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('A new warm-up tag was made.', 'success'));
    expect(m.regenerate).toHaveBeenCalledTimes(1);
  });

  it('reports a refused new tag', async () => {
    m.confirm.mockResolvedValue(true);
    m.regenerate.mockRejectedValue(new Error('Not allowed'));
    renderWithProviders(<WarmupSettingsTab />);
    fireEvent.click(screen.getByRole('button', { name: 'New tag' }));
    await waitFor(() => expect(m.notify).toHaveBeenCalledWith('Not allowed', 'error'));
  });
});
