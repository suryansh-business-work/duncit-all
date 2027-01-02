import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import LiveRolesDock from '../LiveRolesDock';
import { renderLive } from './fixtures';

vi.mock('../useMyLiveRoles', () => ({
  useMyLiveRoles: () => {
    throw new Error('boom');
  },
}));

afterEach(() => vi.restoreAllMocks());

describe('LiveRolesDock error boundary', () => {
  it('keeps the rest of Home standing when the bar fails', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderLive(
      <>
        <p>the feed</p>
        <LiveRolesDock />
      </>
    );

    expect(screen.getByText('the feed')).toBeInTheDocument();
    expect(screen.queryByTestId('live-dock')).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
