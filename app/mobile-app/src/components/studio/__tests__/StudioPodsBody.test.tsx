import { fireEvent, screen } from '@testing-library/react-native';

import { renderWithProviders } from '@/utils/test-utils';

import { EMPTY_STUDIO_FIGURES, type StudioPod } from '../studio-pods';
import { StudioPodsBody, type PodActions } from '../StudioPodsBody';

const pod: StudioPod = {
  id: 'p1',
  pod_title: 'Sunset Jam',
  pod_date_time: '2099-01-02T12:00:00.000Z',
  pod_end_date_time: '2099-01-02T14:00:00.000Z',
  pod_amount: 400,
  pod_type: 'PAID',
  no_of_spots: 10,
  attendee_count: 4,
  pod_attendees: ['u1', 'u2'],
  host_names: ['Asha'],
  owner_name: 'The Loft',
  bucket: 'UPCOMING',
  is_test: false,
  cancelled_at: null,
};

const show = (actions: PodActions, carded?: boolean) =>
  renderWithProviders(
    <StudioPodsBody
      state={{
        pods: [pod],
        figures: { ...EMPTY_STUDIO_FIGURES, total: 1 },
        isLoading: false,
        hasError: false,
        refetch: jest.fn(),
      }}
      emptyKey="mweb.studioPods.venueEmpty"
      scopeKey="mweb.studioPods.venues"
      testID="pods"
      carded={carded}
      {...actions}
    />,
  );

describe('a studio pod row', () => {
  it('opens the pod when tapped and offers its actions from the overflow', () => {
    const onOpenPod = jest.fn();
    const onRequestChange = jest.fn();
    show({ onOpenPod, onRequestChange, requestChangeLabel: 'Request change venue' });

    fireEvent.press(screen.getByTestId('pods-row-p1'));
    expect(onOpenPod).toHaveBeenCalledWith(pod);

    fireEvent.press(screen.getByTestId('pods-row-p1-actions'));
    fireEvent.press(screen.getByTestId('studio-pod-action-request-change'));
    expect(onRequestChange).toHaveBeenCalledWith(pod);
    expect(screen.queryByTestId('studio-pod-action-request-change')).toBeNull();
  });

  it('is neither tappable nor given an overflow when the studio offers nothing', () => {
    show({});
    expect(screen.getByTestId('pods-row-p1')).toHaveTextContent(/Sunset Jam/);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('a studio pod list', () => {
  it('gives each pod a card of its own only where asked', () => {
    show({}, true);
    expect(screen.getByTestId('pods-card-p1')).toHaveTextContent(/Sunset Jam/);
  });

  it('keeps one hairline list otherwise', () => {
    show({});
    expect(screen.queryByTestId('pods-card-p1')).toBeNull();
  });
});
