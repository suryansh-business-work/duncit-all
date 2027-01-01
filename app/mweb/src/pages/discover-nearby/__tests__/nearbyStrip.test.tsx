import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { MockedProvider } from '@apollo/client/testing/react';
import NearbyPin from '../NearbyPin';
import NearbyPodStrip from '../NearbyPodStrip';

const row = (id: string, title: string, km: number) => ({
  distance_km: km,
  lat: 1,
  lng: 2,
  pod: {
    id,
    pod_id: `${id}-slug`,
    pod_title: title,
    club_slug: 'art',
    pod_date_time: '2027-03-01T10:00:00.000Z',
    pod_amount: 0,
    pod_type: 'FREE',
    no_of_spots: 10,
    pod_images_and_videos: [],
  },
});

function Where() {
  return <p data-testid="where">{useLocation().pathname}</p>;
}

const mount = (rows: ReturnType<typeof row>[]) =>
  render(
    <MockedProvider>
      <MemoryRouter>
        <NearbyPodStrip rows={rows} />
        <Routes>
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </MockedProvider>,
  );

describe('the pods under the nearby map', () => {
  it('lists each pod in the order found, with how far it is', () => {
    mount([row('a', 'Clay night', 1.2), row('b', 'Quiz', 3)]);
    const cards = screen.getAllByRole('button');
    expect(cards.map((card) => card.getAttribute('aria-label'))).toEqual([
      expect.stringMatching(/^Clay night.*1\.2 km/),
      expect.stringMatching(/^Quiz.*3 km/),
    ]);
  });

  it('opens the pod of the card that is tapped', () => {
    mount([row('a', 'Clay night', 1.2)]);
    fireEvent.click(screen.getByTestId('nearby-strip-a'));
    expect(screen.getByTestId('where').textContent).toContain('a-slug');
  });

  it('is not there when nothing was found', () => {
    mount([]);
    expect(screen.queryByTestId('nearby-strip')).not.toBeInTheDocument();
  });
});

describe('a pin on the nearby map', () => {
  it('is shielded from the map and still opens on a click its events never leave', () => {
    const onOpen = vi.fn();
    // What the Maps API does: nothing gets past the element.
    const shield = vi.fn((element: HTMLElement) => element.addEventListener('click', (event) => event.stopPropagation()));
    const view = render(<NearbyPin x={1} y={2} count={1} label="One pod" index={0} selected={false} onOpen={onOpen} shield={shield} />);
    const pin = screen.getByRole('button', { name: 'One pod' });
    expect(shield).toHaveBeenCalledWith(pin);
    fireEvent.click(pin);
    expect(onOpen).toHaveBeenCalledTimes(1);
    view.unmount();
    pin.click();
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});
