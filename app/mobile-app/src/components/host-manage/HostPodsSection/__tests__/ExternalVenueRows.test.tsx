import { fireEvent, screen } from '@testing-library/react-native';

import { HostPodsList } from '@/components/host-manage/HostPodsList';
import { VenueRequestsSection } from '@/components/host-manage/HostPodsSection/VenueRequestsSection';
import { RequestedPodRow, YourPodRow } from '@/components/host-pods-pages/HostPodsRows';
import type { HostPod } from '@/hooks/useHostPods';
import type { HostPodsPageRow } from '@/hooks/useHostPodsTab';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));

const pod = {
  id: 'p1',
  pod_id: 'pod-1',
  pod_title: 'Rooftop Jam',
  pod_type: 'PAID',
  pod_images_and_videos: [],
  venue_approval_status: 'DECLINED',
  venue_decline_reason: 'No photos',
  host_venue: { name: 'Chai Courtyard' },
};
const handlers = { onOpen: jest.fn(), onActions: jest.fn() };
const NEXT = /Fix this venue, pick another one, or use a Duncit venue/;

describe('a rejected external venue in the host’s pod lists', () => {
  it('reads as Duncit’s answer on the pods list', () => {
    renderWithProviders(
      <HostPodsList
        pods={[pod] as unknown as HostPod[]}
        visible={[pod] as unknown as HostPod[]}
        isLoading={false}
        {...handlers}
      />,
    );
    expect(screen.getByText('Venue not approved')).toBeOnTheScreen();
    expect(screen.getByText(NEXT)).toBeOnTheScreen();
  });

  it('names the venue in the venue requests section', () => {
    renderWithProviders(
      <VenueRequestsSection
        testID="rejected"
        title="Rejected"
        emptyText={null}
        pods={[pod] as unknown as HostPod[]}
        isLoading={false}
        {...handlers}
      />,
    );
    expect(screen.getByText('Chai Courtyard')).toBeOnTheScreen();
    expect(screen.getByText('Venue not approved')).toBeOnTheScreen();
  });

  it('gives the reason on Requested Pods', () => {
    renderWithProviders(<RequestedPodRow pod={pod as unknown as HostPodsPageRow} {...handlers} />);
    expect(screen.getByText('Chai Courtyard')).toBeOnTheScreen();
    expect(screen.getByText(/Reason: No photos/)).toBeOnTheScreen();
  });

  it('says the same on Your Pods', () => {
    renderWithProviders(<YourPodRow pod={pod as unknown as HostPodsPageRow} {...handlers} />);
    expect(screen.getByText('Venue not approved')).toBeOnTheScreen();
    expect(screen.getByText(NEXT)).toBeOnTheScreen();
  });
});

describe('a pod a Duncit venue turned down', () => {
  const booked = { ...pod, host_venue: null, venue_decline_reason: null, place_label: 'Hall A' };
  const NOTE = /Venue rejected your slot request/;

  it('shows the venue note on Your Pods and on the pods list', () => {
    renderWithProviders(<YourPodRow pod={booked as unknown as HostPodsPageRow} {...handlers} />);
    expect(screen.getByTestId('host-pod-rejected-note-p1')).toHaveTextContent(NOTE);
    screen.unmount();

    renderWithProviders(
      <HostPodsList
        pods={[booked] as unknown as HostPod[]}
        visible={[booked] as unknown as HostPod[]}
        isLoading={false}
        {...handlers}
      />,
    );
    expect(screen.getByTestId('host-pod-rejected-note-p1')).toHaveTextContent(NOTE);
  });

  it('names the place label, then the zone, then a dash on Requested Pods', () => {
    renderWithProviders(
      <RequestedPodRow pod={booked as unknown as HostPodsPageRow} {...handlers} />,
    );
    expect(screen.getByText('Hall A')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-request-note-p1')).toHaveTextContent(NOTE);
    expect(screen.queryByText(/Reason:/)).toBeNull();
    screen.unmount();

    const zoned = { ...booked, place_label: null, zone_name: 'Gomti Nagar' };
    renderWithProviders(
      <RequestedPodRow pod={zoned as unknown as HostPodsPageRow} {...handlers} />,
    );
    expect(screen.getByText('Gomti Nagar')).toBeOnTheScreen();
    screen.unmount();

    const placeless = { ...booked, place_label: null, zone_name: null };
    renderWithProviders(
      <RequestedPodRow pod={placeless as unknown as HostPodsPageRow} {...handlers} />,
    );
    expect(screen.getByText('—')).toBeOnTheScreen();
  });

  it('shows the note in the requests section and opens the pressed pod', () => {
    const onOpen = jest.fn();
    renderWithProviders(
      <VenueRequestsSection
        testID="rejected"
        title="Rejected"
        emptyText={null}
        pods={[booked] as unknown as HostPod[]}
        isLoading={false}
        onOpen={onOpen}
        onActions={jest.fn()}
      />,
    );
    expect(screen.getByText('Hall A')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-request-note-p1')).toHaveTextContent(NOTE);
    fireEvent.press(screen.getByTestId('venue-request-open-p1'));
    expect(onOpen).toHaveBeenCalledWith(booked);
  });
});

describe('a pod request a Duncit venue has not answered yet', () => {
  const waiting = {
    ...pod,
    host_venue: null,
    venue_id: 'venue-1',
    venue_approval_status: 'PENDING',
    venue_decline_reason: null,
  };

  it('carries no rejection note on Requested Pods', () => {
    renderWithProviders(
      <RequestedPodRow pod={waiting as unknown as HostPodsPageRow} {...handlers} />,
    );
    expect(screen.getByText('Rooftop Jam')).toBeOnTheScreen();
    expect(screen.queryByTestId('venue-request-note-p1')).toBeNull();
  });

  it('offers the venue’s chat and contact in the requests section', () => {
    renderWithProviders(
      <VenueRequestsSection
        testID="requested"
        title="Requested"
        emptyText="None"
        pods={[waiting] as unknown as HostPod[]}
        isLoading={false}
        {...handlers}
      />,
    );
    expect(screen.getByTestId('venue-request-chat-p1')).toBeOnTheScreen();
    expect(screen.getByTestId('venue-request-contact-p1')).toBeOnTheScreen();
  });
});
