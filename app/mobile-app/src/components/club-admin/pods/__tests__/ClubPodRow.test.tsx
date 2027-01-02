import { fireEvent, screen } from '@testing-library/react-native';
import { formatMoney } from '@duncit/utils';

import type { ClubAdminPodRow } from '@/hooks/useClubAdminPods';
import { renderWithProviders } from '@/utils/test-utils';
import { ClubPodRow } from '../ClubPodRow';

jest.mock('@/hooks/useTranslation', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});
jest.mock('@/hooks/usePublicFinance', () => ({ usePublicFinance: () => ({ currency: '₹' }) }));

const podOf = (patch: Record<string, unknown> = {}) =>
  ({
    id: 'p1',
    pod_title: 'Sunday Smash',
    is_active: true,
    is_deleted: false,
    completed_at: null,
    venue_approval_status: null,
    place_label: 'Gomti Nagar, Lucknow',
    seats_taken: 6,
    no_of_spots: 10,
    host_names: ['Asha', 'Bo'],
    pod_type: 'PAID',
    pod_amount: 250,
    attendance: { recorded: true, attended_seats: 4, booked_seats: 6 },
    ...patch,
  }) as unknown as ClubAdminPodRow;

const mount = (pod: ClubAdminPodRow) => {
  const onOpen = jest.fn();
  const onActions = jest.fn();
  renderWithProviders(
    <ClubPodRow pod={pod} when="9 Jan, 6 PM" testID="row" onOpen={onOpen} onActions={onActions} />,
  );
  return { onOpen, onActions };
};

describe('ClubPodRow', () => {
  it('shows the title, status, when and place', () => {
    mount(podOf());
    expect(screen.getByText('Sunday Smash')).toBeOnTheScreen();
    expect(screen.getByTestId('row-status')).toHaveTextContent('clubAdmin.podStatus.active');
    expect(screen.getByText('9 Jan, 6 PM')).toBeOnTheScreen();
    expect(screen.getByTestId('row-place')).toHaveTextContent('Gomti Nagar, Lucknow');
  });

  it('hides the place line when the pod has none', () => {
    mount(podOf({ place_label: '' }));
    expect(screen.queryByTestId('row-place')).toBeNull();
  });

  it('shows spots, attended and the ticket price', () => {
    mount(podOf());
    expect(screen.getByTestId('row-spots')).toHaveTextContent('6 / 10mweb.studioPods.spots');
    expect(screen.getByTestId('row-attended')).toHaveTextContent('4 / 6mweb.studioPods.attended');
    expect(screen.getByTestId('row-ticket')).toHaveTextContent(
      `${formatMoney(250, { symbol: '₹' })}mweb.studioPods.ticket`,
    );
  });

  it('does not report a confident zero when attendance was never recorded', () => {
    mount(podOf({ attendance: { recorded: false, attended_seats: 0, booked_seats: 6 } }));
    expect(screen.getByTestId('row-attended')).toHaveTextContent(
      'mweb.studioPods.attendedNonemweb.studioPods.attended',
    );
  });

  it('reads a free pod as free, not as a zero price', () => {
    mount(podOf({ pod_type: 'FREE', pod_amount: 0 }));
    expect(screen.getByTestId('row-ticket')).toHaveTextContent(
      'mweb.podDetails.freemweb.studioPods.ticket',
    );
  });

  it('lists the hosts, skipping blank names', () => {
    mount(podOf({ host_names: ['Asha', '', 'Bo'] }));
    expect(screen.getByTestId('row-hosts')).toHaveTextContent('mweb.studioPods.hosts: Asha, Bo');
  });

  it('says there are no hosts', () => {
    mount(podOf({ host_names: [] }));
    expect(screen.getByTestId('row-hosts')).toHaveTextContent(
      'mweb.studioPods.hosts: mweb.studioPods.hostsNone',
    );
  });

  it('reflects the pod status in the chip', () => {
    mount(podOf({ is_deleted: true }));
    expect(screen.getByTestId('row-status')).toHaveTextContent('clubAdmin.podStatus.cancelled');
  });

  it('opens the pod from its body and the actions from the menu button', () => {
    const { onOpen, onActions } = mount(podOf());
    fireEvent.press(screen.getByTestId('row-open'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onActions).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('row-actions'));
    expect(onActions).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('row-open').props['aria-label']).toBe('Sunday Smash');
    expect(screen.getByLabelText('mweb.hostManage.podActions')).toBeOnTheScreen();
  });

  it('is read-only without an actions handler: no menu button, the body still opens', () => {
    const onOpen = jest.fn();
    renderWithProviders(
      <ClubPodRow pod={podOf()} when="9 Jan, 6 PM" testID="row" onOpen={onOpen} />,
    );
    expect(screen.queryByTestId('row-actions')).toBeNull();
    expect(screen.queryByLabelText('mweb.hostManage.podActions')).toBeNull();
    fireEvent.press(screen.getByTestId('row-open'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('draws a cover for a row that carries media, and none for one that does not', () => {
    mount(
      podOf({
        pod_images_and_videos: [
          { url: 'https://cdn/run.mp4', type: 'VIDEO' },
          { url: 'https://cdn/run.jpg', type: 'IMAGE' },
        ],
      }),
    );
    expect(screen.getByTestId('row-thumb')).toBeOnTheScreen();
    screen.unmount();

    mount(podOf());
    expect(screen.queryByTestId('row-thumb')).toBeNull();
  });
});
