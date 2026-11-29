import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { makeSocialAccount } from '../mocks';
import AccountRow from '../../src/pages/social-accounts-page/accounts/AccountRow';

/**
 * A healthy Facebook or Instagram account can be reconnected in place — the
 * token and permissions are renewed and the account keeps its row, inbox and
 * history. Disconnect then Connect would delete them and start a new account
 * (what changed both accounts' ids on 29 Nov).
 */

const handlers = () => ({
  onSync: vi.fn().mockResolvedValue(undefined),
  onReconnect: vi.fn().mockResolvedValue(undefined),
  onSetOwner: vi.fn(),
  onDisconnect: vi.fn(),
});

describe('AccountRow — reconnect in place', () => {
  it.each(['INSTAGRAM', 'FACEBOOK'] as const)('offers Reconnect beside Sync on a healthy %s account', (platform) => {
    const props = handlers();
    renderWithProviders(<AccountRow account={makeSocialAccount({ platform, name: 'Duncit' })} {...props} />);
    expect(screen.getByTestId('social-sync-sa1')).toBeInTheDocument();
    const keep = screen.getByRole('button', { name: 'Reconnect Duncit: renews its token and permissions and keeps its inbox and history' });
    fireEvent.click(keep);
    expect(props.onReconnect).toHaveBeenCalledTimes(1);
    expect(props.onDisconnect).not.toHaveBeenCalled();
  });

  it('keeps the plain Reconnect for an expired account, and offers nothing extra on other networks', () => {
    const { unmount } = renderWithProviders(<AccountRow account={makeSocialAccount({ platform: 'INSTAGRAM', status: 'EXPIRED' })} {...handlers()} />);
    expect(screen.getByTestId('social-reconnect-sa1')).toBeInTheDocument();
    expect(screen.queryByTestId('social-reconnect-keep-sa1')).not.toBeInTheDocument();
    unmount();
    renderWithProviders(<AccountRow account={makeSocialAccount({ platform: 'LINKEDIN' })} {...handlers()} />);
    expect(screen.queryByTestId('social-reconnect-keep-sa1')).not.toBeInTheDocument();
  });
});
