import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../testkit';

const seen = vi.hoisted(() => ({ categories: [] as unknown[] }));

vi.mock('../../../tech/src/pages/environment/EnvVariablesTab', () => ({
  default: (p: { category?: string }) => {
    seen.categories.push(p.category);
    return <div data-testid="env-tab">{p.category}</div>;
  },
}));
// The page sits behind the emailed-code gate; this session is already unlocked.
vi.mock('../../../tech/src/pages/environment/access-gate/useEnvAccess', () => ({
  useEnvAccess: () => ({
    access: { unlocked: true, expires_at: '2026-12-02T12:00:00.000Z', sent_to: 'ad***@duncit.com' },
    loading: false,
    pending: null,
    sending: false,
    verifying: false,
    locking: false,
    retry: vi.fn(),
    send: vi.fn(),
    verify: vi.fn(),
    lock: vi.fn(),
  }),
}));

import CallSettingsPage from '../../src/pages/calls/settings';

describe('Carrier Settings', () => {
  it('opens on the Vobiz keys behind the access gate, under its own heading', () => {
    renderWithProviders(<CallSettingsPage />, { initialEntries: ['/calls/settings'] });
    expect(screen.getByRole('heading', { level: 1, name: 'Carrier Settings' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Vobiz' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('env-tab')).toHaveTextContent('VOBIZ');
  });

  it('switches the editor to the Twilio keys', () => {
    renderWithProviders(<CallSettingsPage />, { initialEntries: ['/calls/settings'] });
    fireEvent.click(screen.getByRole('tab', { name: 'Twilio' }));
    expect(screen.getByTestId('env-tab')).toHaveTextContent('TWILIO');
    expect(seen.categories).toContain('TWILIO');
  });

  it('opens the tab a link names, as the not-configured alert links it', () => {
    renderWithProviders(<CallSettingsPage />, { initialEntries: ['/calls/settings?selectedtab=twilio'] });
    expect(screen.getByRole('tab', { name: 'Twilio' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('env-tab')).toHaveTextContent('TWILIO');
  });
});
