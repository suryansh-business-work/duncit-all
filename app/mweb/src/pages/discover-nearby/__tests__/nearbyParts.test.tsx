import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fallbackT } from '../../../i18n/fallback';
import NearbyToolbar from '../NearbyToolbar';
import NearbyMapStyle from '../NearbyMapStyle';
import { NearbyBanner, NearbyProblem } from '../NearbyNotice';
import NearbyPodDrawer from '../NearbyPodDrawer';
import type { NearbyPodData } from '../queries';

const h = vi.hoisted(() => ({ openPod: vi.fn() }));
vi.mock('../../../lib/open-pod', () => ({ openPod: h.openPod }));
// The pod card has its own suite; here it only has to show which pod it is and open it.
vi.mock('../../home-page/PodCard', () => ({
  default: (p: { pod: NearbyPodData; hostName?: string; onOpen: () => void }) => (
    <button type="button" data-testid={`card-${p.pod.id}`} onClick={p.onOpen}>
      {p.pod.pod_title} {p.hostName}
    </button>
  ),
}));

beforeEach(() => h.openPod.mockReset());

describe('NearbyToolbar', () => {
  const renderBar = (summary?: string) => {
    const props = { summary, onBack: vi.fn(), onFilter: vi.fn() };
    render(<NearbyToolbar {...props} />);
    return props;
  };

  it('shows the title and the summary once known, with no map style over the map', () => {
    renderBar('3 pods within 5 km');
    expect(screen.getByRole('heading', { name: fallbackT('discoverNearby.title') })).toBeInTheDocument();
    expect(screen.getByTestId('nearby-summary')).toHaveTextContent('3 pods within 5 km');
    expect(screen.queryByTestId('nearby-layer-theme')).toBeNull();
  });

  it('has no summary line before the answer', () => {
    renderBar();
    expect(screen.queryByTestId('nearby-summary')).toBeNull();
  });

  it('goes back or opens the filter', () => {
    const props = renderBar();
    fireEvent.click(screen.getByRole('button', { name: fallbackT('discoverNearby.back') }));
    fireEvent.click(screen.getByRole('button', { name: fallbackT('discoverNearby.filterButton') }));
    expect(props.onBack).toHaveBeenCalledTimes(1);
    expect(props.onFilter).toHaveBeenCalledTimes(1);
  });
});

describe('NearbyMapStyle', () => {
  it('offers the three styles under its label, the current one pressed, and ignores a click on it', () => {
    const onLayer = vi.fn();
    render(<NearbyMapStyle layer="theme" onLayer={onLayer} />);
    expect(screen.getByRole('group', { name: fallbackT('discoverNearby.layer.label') })).toBeInTheDocument();
    expect(screen.getByTestId('nearby-layer-theme')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('nearby-layer-contrast')).toHaveTextContent(fallbackT('discoverNearby.layer.contrast'));
    fireEvent.click(screen.getByTestId('nearby-layer-light'));
    expect(onLayer).toHaveBeenCalledWith('light');
    fireEvent.click(screen.getByTestId('nearby-layer-theme'));
    expect(onLayer).toHaveBeenCalledTimes(1);
  });
});

describe('NearbyNotice', () => {
  it('names the problem as a heading, says what to do, and retries', () => {
    const onRetry = vi.fn();
    render(<NearbyProblem testId="oops" title="The map did not load" message="Check your connection." onRetry={onRetry} />);
    expect(screen.getByRole('heading', { name: 'The map did not load' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Check your connection.');
    fireEvent.click(screen.getByTestId('oops-retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('offers no retry when trying again cannot help', () => {
    render(<NearbyProblem testId="soon" tone="info" icon={<span data-testid="clock" />} title="Coming soon" message="Still rolling out." />);
    expect(screen.getByRole('heading', { name: 'Coming soon' })).toBeInTheDocument();
    expect(screen.getByTestId('clock')).toBeInTheDocument();
    expect(screen.queryByTestId('soon-retry')).toBeNull();
  });

  it('floats a note over the map', () => {
    render(<NearbyBanner testId="note" message="No live pods within 5 km." />);
    expect(screen.getByTestId('note')).toHaveTextContent('No live pods within 5 km.');
  });
});

describe('NearbyPodDrawer', () => {
  const pods: NearbyPodData[] = [
    { id: 'p1', pod_id: 'sketch', pod_title: 'Sketch Night', club_slug: 'art', host_names: ['Riya', 'Kabir'] },
    { id: 'p2', pod_id: 'loops', pod_title: 'Loops', club_slug: 'art', host_names: null },
  ];
  const Where = () => <span data-testid="where">{useLocation().pathname}</span>;
  const renderDrawer = (open: boolean) => {
    const onClose = vi.fn();
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <Where />
                <NearbyPodDrawer place={open ? { key: 'k', lat: 1, lng: 1, distance_km: 1.5, pods } : null} onClose={onClose} />
              </>
            }
          />
        </Routes>
      </MemoryRouter>,
    );
    return onClose;
  };

  it('stays shut with no place', () => {
    renderDrawer(false);
    expect(screen.queryByText(fallbackT('discoverNearby.drawerTitle'))).toBeNull();
  });

  it('lists every pod at the place with its hosts and how far it is', () => {
    renderDrawer(true);
    expect(screen.getByText(fallbackT('discoverNearby.drawerTitle'))).toBeInTheDocument();
    expect(screen.getByText(fallbackT('discoverNearby.distance', { vars: { distance: '1.5' } }))).toBeInTheDocument();
    expect(screen.getByTestId('card-p1')).toHaveTextContent('Sketch Night Riya, Kabir');
    expect(screen.getByTestId('card-p2')).toHaveTextContent('Loops');
  });

  it('opens the full pod from the button or the card, and closes', () => {
    const onClose = renderDrawer(true);
    fireEvent.click(screen.getByTestId('nearby-view-full-p2'));
    expect(h.openPod).toHaveBeenLastCalledWith(expect.any(Function), pods[1]);
    fireEvent.click(screen.getByTestId('card-p1'));
    expect(h.openPod).toHaveBeenLastCalledWith(expect.any(Function), pods[0]);
    fireEvent.click(screen.getByRole('button', { name: fallbackT('discoverNearby.close') }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
