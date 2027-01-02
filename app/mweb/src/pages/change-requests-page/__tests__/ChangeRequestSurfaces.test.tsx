import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import type { PodChangeRow } from '@duncit/utils';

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
    render(
      <MemoryRouter>
        <StudioChangeRequests role="VENUE" />
      </MemoryRouter>,
    );
    expect(board.mock.calls.at(-1)?.[0]).toMatchObject({ role: 'VENUE', appearance: 'member' });
  });

  it.each([
    ['the page', <ChangeRequestsPage key="page" />],
    ['a studio', <StudioChangeRequests key="studio" role="HOST" />],
  ])('opens a request on its pod from %s', (_name, surface) => {
    const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
    render(
      <MemoryRouter>
        {surface}
        <Where />
      </MemoryRouter>,
    );
    const { onOpenPod } = board.mock.calls.at(-1)?.[0] as { onOpenPod: (row: PodChangeRow) => void };
    act(() => onOpenPod({ pod: { club_slug: 'smash', pod_slug: 'night-smash' } } as PodChangeRow));
    expect(screen.getByTestId('where')).toHaveTextContent('/club/smash/pod/night-smash');
  });
});
