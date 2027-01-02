import { fireEvent, screen } from '@testing-library/react-native';

import { LiveRoleCarousel } from '@/components/live-roles/LiveRoleCarousel';
import type { LiveRoleGroup } from '@/utils/live-roles';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => true }));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatTime: () => '6:00 PM' }),
}));

const group = (role: LiveRoleGroup['role'], id: string): LiveRoleGroup => ({
  role,
  pods: [
    {
      pod_id: id,
      title: `Pod ${id}`,
      venue_name: 'Blue Tokai',
      space_name: 'Rooftop',
      starts_at: '2020-01-02T12:00:00.000Z',
      guest_count: 12,
      attended_count: 3,
      guest_names: [],
      host: null,
      venue: null,
      club_admin: null,
    },
  ],
});

describe('LiveRoleCarousel', () => {
  it('opens the role of whichever card is pressed when several are live', () => {
    const onOpen = jest.fn();
    renderWithProviders(
      <LiveRoleCarousel
        groups={[group('host', 'p1'), group('venue', 'p2')]}
        compact={false}
        onOpen={onOpen}
      />,
    );
    expect(screen.getByTestId('live-carousel')).toBeOnTheScreen();

    fireEvent.press(screen.getByTestId('live-card-venue'));
    expect(onOpen).toHaveBeenLastCalledWith('venue');
    fireEvent.press(screen.getByTestId('live-card-host'));
    expect(onOpen).toHaveBeenLastCalledWith('host');
  });
});
