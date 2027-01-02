import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import { OwnVenueReviewCard } from '@/components/pod-pending/OwnVenueReviewCard';
import type { PodPendingView } from '@/hooks/usePodPendingView';
import { graphqlRequest } from '@/services/graphql.client';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@/services/graphql.client', () => ({ graphqlRequest: jest.fn() }));
let mockSearch = true;
jest.mock('@/hooks/useHostVenueOptions', () => ({
  useHostVenueOptions: () => ({ google_search_enabled: mockSearch, max_images: 5 }),
}));
jest.mock('@/components/create-pod/own-venue/SavedVenuePicker', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    SavedVenuePicker: ({ picked, onPick }: { picked: string; onPick: (venue: object) => void }) => (
      <Pressable
        testID="saved"
        onPress={() =>
          onPick({
            id: 'gp9',
            name: 'Lake House',
            address: '',
            landmark: '',
            google_place_id: 'gp9',
            image_urls: [],
            review_status: 'APPROVED',
          })
        }
      >
        <Text>{picked}</Text>
      </Pressable>
    ),
  };
});
jest.mock('@/components/create-pod/own-venue/OwnVenuePlaceSearch', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    OwnVenuePlaceSearch: ({ onPick }: { onPick: (id: string, typed: string) => void }) => (
      <Pressable testID="search" onPress={() => onPick('gp2', 'lake hou')} />
    ),
  };
});
jest.mock('@/components/create-pod/own-venue/OwnVenuePlacePreview', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    OwnVenuePlacePreview: ({ placeId, onRemove }: { placeId: string; onRemove: () => void }) => (
      <Pressable testID="preview" onPress={onRemove}>
        <Text>{placeId}</Text>
      </Pressable>
    ),
  };
});
jest.mock('@/components/create-pod/MediaUploadField', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    MediaUploadField: ({ onChange }: { onChange: (text: string) => void }) => (
      <Pressable testID="photos" onPress={() => onChange('https://img/new.jpg')} />
    ),
  };
});
jest.mock('@/components/host-request-toast/HostQuickResubmit', () => {
  const { Pressable } = jest.requireActual('react-native');
  return {
    HostQuickResubmit: ({ onClose, onSent }: { onClose: () => void; onSent: () => void }) => (
      <>
        <Pressable testID="quick-close" onPress={onClose} />
        <Pressable testID="quick-sent" onPress={onSent} />
      </>
    ),
  };
});

const mockedRequest = graphqlRequest as jest.Mock;
const venue = {
  name: 'Chai Courtyard',
  address: '7 Vibhuti Khand',
  landmark: '',
  google_place_id: null,
  image_urls: [],
  review_status: 'REJECTED',
  rejection_reason: 'No photos of the place',
  closed: false,
} as unknown as NonNullable<PodPendingView['pod']['host_venue']>;

const onSent = jest.fn();
const renderCard = (over: Partial<typeof venue> = {}) =>
  renderWithProviders(
    <OwnVenueReviewCard podId="p1" venue={{ ...venue, ...over }} onSent={onSent} />,
  );
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID));
const send = async () => {
  await act(async () => {
    press('own-venue-fix-send');
  });
};
const sentVenue = () => mockedRequest.mock.calls[0][1].input.host_venue;

beforeEach(() => {
  mockSearch = true;
  mockedRequest.mockReset();
  mockedRequest.mockResolvedValue({ hostResubmitPod: { id: 'p1' } });
  onSent.mockReset();
});

describe('the external venue review card', () => {
  it('gives the reason and both ways on once rejected', () => {
    renderCard();
    expect(screen.getByTestId('own-venue-reason')).toHaveTextContent(/No photos of the place/);
    expect(screen.getByTestId('own-venue-fix')).toBeOnTheScreen();
    expect(screen.getByTestId('own-venue-use-duncit')).toBeOnTheScreen();
  });

  it.each([
    ['PENDING', false],
    ['APPROVED', false],
    ['REJECTED', true],
  ])('offers nothing to resend when %s and closed is %s', (review_status, closed) => {
    renderCard({ review_status, closed } as Partial<typeof venue>);
    expect(screen.getByTestId('own-venue-review')).toBeOnTheScreen();
    expect(screen.queryByTestId('own-venue-fix')).toBeNull();
  });

  it('moves the pod to a Duncit venue through the quick resend', () => {
    renderCard();
    press('own-venue-use-duncit');
    press('quick-close');
    expect(screen.queryByTestId('quick-sent')).toBeNull();
    press('own-venue-use-duncit');
    press('quick-sent');
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it('resends the venue with the new photo', async () => {
    renderCard();
    press('own-venue-fix');
    press('photos');
    await send();
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    expect(sentVenue()).toEqual({
      name: 'Chai Courtyard',
      address: '7 Vibhuti Khand',
      landmark: '',
      google_place_id: null,
      image_urls: ['https://img/new.jpg'],
    });
  });

  it('fills from a saved venue, and a Google pick keeps the typed name', async () => {
    renderCard();
    press('own-venue-fix');
    press('saved');
    expect(screen.getByTestId('preview')).toHaveTextContent('gp9');
    press('preview');
    expect(screen.queryByTestId('preview')).toBeNull();
    press('search');
    await send();
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    expect(sentVenue()).toMatchObject({ name: 'Lake House', google_place_id: 'gp2' });
  });

  it('names an unnamed venue from the words the host searched with', async () => {
    renderCard({ name: '' });
    press('own-venue-fix');
    press('search');
    await send();
    await waitFor(() => expect(onSent).toHaveBeenCalledTimes(1));
    expect(sentVenue()).toMatchObject({ name: 'lake hou', google_place_id: 'gp2' });
  });

  it('shows what the server refused, and closes', async () => {
    mockSearch = false;
    mockedRequest.mockRejectedValue(new Error('This pod can no longer be sent again.'));
    renderCard();
    press('own-venue-fix');
    expect(screen.queryByTestId('search')).toBeNull();
    await send();
    expect(await screen.findByTestId('own-venue-fix-error')).toBeOnTheScreen();
    expect(onSent).not.toHaveBeenCalled();
    fireEvent(screen.getByTestId('own-venue-fix-dialog'), 'accessibilityEscape');
    expect(screen.queryByTestId('own-venue-fix-send')).toBeNull();
  });
});
