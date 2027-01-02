import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import { VenueCancelPodSheet } from '@/components/studio/VenueCancelPodSheet';
import type { StudioPod } from '@/components/studio/studio-pods';
import { VenueCancelPodDocument } from '@/graphql/venue-pods';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
jest.mock('@/hooks/useDateFormat', () => ({
  useDateFormat: () => ({ formatDateTime: (iso: string) => `at ${iso}` }),
}));

const request = jest.mocked(graphqlRequest);

const pod: StudioPod = {
  id: 'p1',
  pod_title: 'Sunday Smash',
  pod_date_time: '2027-01-09T10:00:00.000Z',
  pod_amount: 300,
  pod_type: 'PAID',
  no_of_spots: 12,
  attendee_count: 8,
  pod_attendees: [],
  host_names: [],
  owner_name: 'The Green Table',
  bucket: 'UPCOMING',
  is_test: false,
};

const RESULT = { pod_id: 'p1', health_penalty: 5, venue_health_score: 90 };

beforeEach(() => {
  request.mockReset();
  request.mockImplementation(((doc: unknown) =>
    Promise.resolve(
      doc === VenueCancelPodDocument
        ? { venueCancelPod: RESULT }
        : { publicAppSettings: { venue_cancel_health_penalty: 5 } },
    )) as never);
});

describe('VenueCancelPodSheet', () => {
  it('keeps the pod without asking the server to cancel it', () => {
    const onClose = jest.fn();
    renderWithProviders(
      <VenueCancelPodSheet pod={pod} onClose={onClose} onCancelled={jest.fn()} />,
    );

    fireEvent.press(screen.getByTestId('venue-cancel-pod-keep'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(request).not.toHaveBeenCalledWith(
      VenueCancelPodDocument,
      expect.anything(),
      expect.anything(),
    );
  });

  it('cancels the pod with the reason typed', async () => {
    const onCancelled = jest.fn();
    renderWithProviders(
      <VenueCancelPodSheet pod={pod} onClose={jest.fn()} onCancelled={onCancelled} />,
    );

    fireEvent.changeText(screen.getByTestId('field-reason'), 'The kitchen flooded');
    fireEvent.press(screen.getByTestId('venue-cancel-pod-confirm'));

    await waitFor(() => expect(onCancelled).toHaveBeenCalledWith(RESULT));
    expect(request).toHaveBeenCalledWith(
      VenueCancelPodDocument,
      { pod_id: 'p1', reason: 'The kitchen flooded' },
      { auth: true },
    );
  });

  it('keeps the sheet open with the server’s reason when it refuses', async () => {
    request.mockImplementation(((doc: unknown) =>
      doc === VenueCancelPodDocument
        ? Promise.reject(new Error('This pod has already started'))
        : new Promise(() => undefined)) as never);
    renderWithProviders(
      <VenueCancelPodSheet pod={pod} onClose={jest.fn()} onCancelled={jest.fn()} />,
    );

    fireEvent.changeText(screen.getByTestId('field-reason'), 'The kitchen flooded');
    fireEvent.press(screen.getByTestId('venue-cancel-pod-confirm'));

    expect(await screen.findByTestId('venue-cancel-pod-error')).toHaveTextContent(
      'This pod has already started',
    );
  });
});
