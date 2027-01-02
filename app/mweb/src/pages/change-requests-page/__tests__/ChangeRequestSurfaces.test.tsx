import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';

import ChangeRequestsPage from '..';
import StudioChangeRequests from '../../../components/studio-pods/StudioChangeRequests';

const board = vi.hoisted(() => vi.fn());
vi.mock('@duncit/pod-change-requests', async (orig) => ({
  ...(await orig<object>()),
  ChangeRequestBoard: (props: { role?: string; appearance?: string }) => {
    board(props);
    return <div data-testid="board" />;
  },
}));

describe('mWeb change request surfaces', () => {
  it('draws the board with the member headings on the page', () => {
    render(
      <MemoryRouter>
        <ChangeRequestsPage role="HOST" />
      </MemoryRouter>,
    );
    expect(screen.getByTestId('board')).toBeInTheDocument();
    expect(board.mock.calls.at(-1)?.[0]).toMatchObject({ role: 'HOST', appearance: 'member' });
  });

  it('draws it the same way inside a studio', () => {
    render(<StudioChangeRequests role="VENUE" />);
    expect(board.mock.calls.at(-1)?.[0]).toMatchObject({ role: 'VENUE', appearance: 'member' });
  });
});
