import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import HomeRoute from '../HomeRoute';

const waitlist = vi.hoisted(() => ({ on: false }));

vi.mock('../../../components/city-launch', () => ({
  useWaitlistCity: () => waitlist.on,
  CityLaunchView: () => <p>waitlist</p>,
}));
vi.mock('../HomePage', () => ({ default: () => <p>feed</p> }));
vi.mock('../../../components/live-roles/LiveRolesDock', () => ({ default: () => <p>live bar</p> }));

describe('HomeRoute', () => {
  it.each([
    [false, 'feed'],
    [true, 'waitlist'],
  ])('shows the live bar with the feed and with a city waitlist (waitlisted: %s)', (on, shown) => {
    waitlist.on = on;
    render(<HomeRoute superCategorySlug="" locationId="loc-1" zoneName="" />);

    expect(screen.getByText(shown)).toBeInTheDocument();
    expect(screen.getByText('live bar')).toBeInTheDocument();
  });
});
