import { fireEvent, screen } from '@testing-library/react';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { describe, expect, it, vi } from 'vitest';
import LiveRoleCard from '../LiveRoleCard';
import { livePod, renderLive } from './fixtures';

describe('LiveRoleCard', () => {
  it('names the part, the pod, where it is and how many are in, and opens on a tap', () => {
    const onOpen = vi.fn();
    renderLive(<LiveRoleCard group={{ role: 'host', pods: [livePod()] }} compact={false} onOpen={onOpen} />);

    const card = screen.getByTestId('live-card-host');
    expect(card).toHaveTextContent('Sunday Badminton');
    expect(card).toHaveTextContent('Court 2 · Court House');
    expect(screen.getByTestId('live-card-host-count')).toHaveTextContent('3/10');
    expect(card.getAttribute('aria-label')).toContain('Sunday Badminton');
    expect(card.getAttribute('aria-label')).toContain('3/10');

    fireEvent.click(card);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('shrinks to one line with the count while the page is scrolled', () => {
    renderLive(<LiveRoleCard group={{ role: 'venue', pods: [livePod()] }} compact onOpen={vi.fn()} />);

    const card = screen.getByTestId('live-card-venue');
    expect(card).toHaveAttribute('data-compact', 'true');
    expect(card).not.toHaveTextContent('Court House');
    expect(card).toHaveTextContent('Sunday Badminton');
    expect(card).toHaveTextContent('3/10');
  });

  it('counts the pods when a part has several, with no single pod’s figures', () => {
    const pods = [livePod(), livePod({ pod_id: 'pod-2', title: 'Chess' })];
    renderLive(<LiveRoleCard group={{ role: 'clubAdmin', pods }} compact={false} onOpen={vi.fn()} />);

    const card = screen.getByTestId('live-card-clubAdmin');
    expect(card).toHaveTextContent('2 events');
    expect(card).not.toHaveTextContent('Sunday Badminton');
    expect(screen.queryByTestId('live-card-clubAdmin-count')).not.toBeInTheDocument();
  });

  it('does not tell a guest how many others have arrived', () => {
    renderLive(
      <ThemeProvider theme={createTheme({ palette: { mode: 'dark' } })}>
        <LiveRoleCard group={{ role: 'ticket', pods: [livePod()] }} compact={false} onOpen={vi.fn()} />
      </ThemeProvider>
    );

    expect(screen.getByTestId('live-card-ticket')).toHaveTextContent('Sunday Badminton');
    expect(screen.queryByTestId('live-card-ticket-count')).not.toBeInTheDocument();
  });
});
