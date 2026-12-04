import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ClubHostDetailViewProps } from '@duncit/club-hosts';
import ClubHostDetailPage from '../index';

// The host page itself has its suite in @duncit/club-hosts; here it only has to get the
// club, the host, mWeb's hosts path and mWeb's pods list.
vi.mock('@duncit/club-hosts', async (orig) => ({
  ...(await orig<object>()),
  ClubHostDetailView: (props: ClubHostDetailViewProps) => (
    <div data-testid="detail-view">
      {`${props.clubId}|${props.userId}|${props.hostsPath}`}
      {props.renderPods({ tab: 'past', lifecycle: 'COMPLETED', emptyText: 'No past pods' })}
    </div>
  ),
}));
vi.mock('../HostPodsList', () => ({
  default: (props: { clubId: string; hostId: string; tab: string; lifecycle: string; emptyText: string }) => (
    <div data-testid="pods-list">{`${props.clubId}|${props.hostId}|${props.tab}|${props.lifecycle}|${props.emptyText}`}</div>
  ),
}));

/** Club Studio › a club › Hosts › one host: the shared host page, wired to mWeb's paths and pods list. */
describe('ClubHostDetailPage', () => {
  it('opens the host in the address, goes back to this club’s hosts, and lists the tab’s pods', () => {
    render(
      <MemoryRouter initialEntries={['/clubs/c1/hosts/h1']}>
        <Routes>
          <Route path="/clubs/:clubId/hosts/:userId" element={<ClubHostDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('detail-view')).toHaveTextContent('c1|h1|/clubs/c1/hosts');
    expect(screen.getByTestId('pods-list')).toHaveTextContent('c1|h1|past|COMPLETED|No past pods');
  });
});
