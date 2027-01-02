import { screen } from '@testing-library/react-native';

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
