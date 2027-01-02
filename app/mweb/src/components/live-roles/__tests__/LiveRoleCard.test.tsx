import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import LiveBar from '../LiveBar';
import LiveRoleCard from '../LiveRoleCard';
import LiveThumb from '../LiveThumb';
import { livePod, renderLive } from './fixtures';

describe('LiveRoleCard', () => {
  it('shows a host the attendance line and the QR mark, and opens on a tap', () => {
    const onOpen = vi.fn();
    renderLive(<LiveRoleCard group={{ role: 'host', pods: [livePod()] }} compact={false} onOpen={onOpen} />);

    const card = screen.getByTestId('live-card-host');
    expect(card).toHaveTextContent('You\'re hosting');
    expect(card).toHaveTextContent('Sunday Badminton');
    expect(card).toHaveTextContent('Take attendance · 3 of 10 in');
    expect(card.getAttribute('aria-label')).toBe(
      'You\'re hosting, Sunday Badminton, Take attendance · 3 of 10 in'
    );
    expect(screen.getByTestId('live-card-host-action').querySelector('svg')).toBeInTheDocument();
    expect(screen.getByTestId('live-dot-pulse')).toBeInTheDocument();
    expect(getComputedStyle(screen.getByTestId('live-card-host-action')).width).toBe('48px');

    fireEvent.click(card);
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('keeps only the picture, the name and the button while the page is scrolled', () => {
    renderLive(<LiveRoleCard group={{ role: 'venue', pods: [livePod()] }} compact onOpen={vi.fn()} />);

    const card = screen.getByTestId('live-card-venue');
    expect(card).toHaveAttribute('data-compact', 'true');
    expect(card).toHaveTextContent('Sunday Badminton');
    expect(card).not.toHaveTextContent('10 guests');
    expect(card).not.toHaveTextContent('Live at your venue');
    expect(screen.getByTestId('live-card-venue-action')).toHaveTextContent('Open');
    expect(getComputedStyle(screen.getByTestId('live-card-venue-action')).width).toBe('32px');
  });

  it('draws the smaller QR mark on a compact card', () => {
    renderLive(<LiveRoleCard group={{ role: 'host', pods: [livePod()] }} compact onOpen={vi.fn()} />);

    const mark = screen.getByTestId('live-card-host-action').querySelector('svg') as SVGElement;
    expect(getComputedStyle(mark).fontSize).toBe('18px');
  });

  it('counts the pods a club admin has live', () => {
    const pods = [livePod(), livePod({ pod_id: 'pod-2', title: 'Chess', venue_name: 'Hall' })];
    renderLive(<LiveRoleCard group={{ role: 'clubAdmin', pods }} compact={false} onOpen={vi.fn()} />);

    const card = screen.getByTestId('live-card-clubAdmin');
    expect(card).toHaveTextContent('2 events running');
    expect(card).toHaveTextContent('2 venues · 20 guests');
    expect(screen.getByTestId('live-card-clubAdmin-action')).toHaveTextContent('View');
  });

  it('leaves the line under the title out when there is nothing to say', () => {
    const pods = [livePod(), livePod({ pod_id: 'pod-2' })];
    renderLive(<LiveRoleCard group={{ role: 'ticket', pods }} compact={false} onOpen={vi.fn()} />);

    expect(screen.getByTestId('live-card-ticket').getAttribute('aria-label')).toBe('Live now, 2 events');
  });
});

describe('LiveThumb', () => {
  it('shows the pod’s picture', () => {
    renderLive(<LiveThumb url="https://cdn.example.com/pod.jpg" size={50} />);

    expect(screen.getByTestId('live-thumb').getAttribute('src')).toContain('cdn.example.com/pod.jpg');
  });

  it('shows the calendar mark where there is no picture', () => {
    const { container } = renderLive(<LiveThumb url={null} size={50} />);

    expect(screen.queryByTestId('live-thumb')).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });
});

describe('LiveBar', () => {
  const fill = () => getComputedStyle(screen.getByTestId('live-progress-fill')).width;

  it.each([
    [3, 10, '30%'],
    [12, 10, '100%'],
    [0, 0, '0%'],
  ])('fills %i of %i as %s', (value, total, width) => {
    renderLive(<LiveBar value={value} total={total} />);

    expect(fill()).toBe(width);
  });
});
