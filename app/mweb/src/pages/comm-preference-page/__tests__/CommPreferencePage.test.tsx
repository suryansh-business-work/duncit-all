/** The hub: one door per channel, and one to offers and news. */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import CommPreferencePage from '..';

const useCommPreference = vi.fn();
vi.mock('../../account-page/comm-preference', () => ({ useCommPreference: () => useCommPreference() }));

const mount = (state: Record<string, unknown>) => {
  useCommPreference.mockReturnValue(state);
  render(
    <MemoryRouter>
      <CommPreferencePage />
    </MemoryRouter>,
  );
};
const email = { channel: 'EMAIL', destination: 'asha@x.com', reachable: true, auth_enabled: true, auth_locked: false };

describe('CommPreferencePage', () => {
  it('leads to each channel the server lists, and to offers and news', () => {
    mount({ loading: false, loadFailed: false, preference: { channels: [email] } });
    expect(screen.getByTestId('comm-channel-EMAIL')).toHaveAttribute('href', '/account/mail-preference');
    expect(screen.queryByTestId('comm-channel-SMS')).not.toBeInTheDocument();
    expect(screen.getByTestId('comm-channel-MARKETING')).toHaveAttribute('href', '/account/marketing-preference');
    expect(screen.getByTestId('comm-channel-MARKETING')).toHaveTextContent('Offers and news');
  });

  it('waits, and says when it could not load', () => {
    mount({ loading: true });
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
    mount({ loading: false, loadFailed: true });
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
