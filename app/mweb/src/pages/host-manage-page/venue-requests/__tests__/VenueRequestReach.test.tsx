import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';

import VenueRequestReach from '../VenueRequestReach';

const loadRoom = vi.fn();
vi.mock('@apollo/client/react', async (orig) => ({
  ...(await orig<typeof import('@apollo/client/react')>()),
  useLazyQuery: () => [loadRoom, { data: undefined, loading: false, error: undefined }],
}));
vi.mock('@duncit/availability-calendar', () => ({
  VenueChatContactSheet: ({ open }: { open: boolean }) => (open ? <div data-testid="contact-sheet" /> : null),
}));

function Where() {
  return <span data-testid="where">{useLocation().pathname}</span>;
}

const renderReach = () =>
  render(
    <MemoryRouter>
      <VenueRequestReach podId="p1" />
      <Where />
    </MemoryRouter>,
  );

describe('VenueRequestReach', () => {
  beforeEach(() => loadRoom.mockReset());

  it('opens this pod’s venue chat', () => {
    renderReach();
    fireEvent.click(screen.getByTestId('venue-request-chat-p1'));
    expect(screen.getByTestId('where')).toHaveTextContent('/venue-chat/p1');
    expect(loadRoom).not.toHaveBeenCalled();
  });

  it('reads the venue’s contact only when asked, then shows it', async () => {
    loadRoom.mockResolvedValue({ data: { venueChatRoom: { host: {}, venue: {} } } });
    renderReach();
    expect(screen.getByTestId('venue-request-contact-p1')).toHaveTextContent('Call Venue');
    expect(screen.queryByTestId('contact-sheet')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('venue-request-contact-p1'));
    expect(await screen.findByTestId('contact-sheet')).toBeInTheDocument();
    expect(loadRoom).toHaveBeenCalledWith({ variables: { pod_id: 'p1' } });
  });
});
