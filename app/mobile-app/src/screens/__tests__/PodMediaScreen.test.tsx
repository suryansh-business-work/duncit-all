import { fireEvent, screen } from '@testing-library/react-native';

import type { PodMediaBoard, PodMediaItem } from '@/hooks/usePodMediaBoard';
import { PodMediaScreen } from '@/screens/PodMediaScreen';
import { renderWithProviders } from '@/utils/test-utils';

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { podId: 'pod-1' } }),
  useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => true }),
}));
jest.mock('@/components/StackScreen', () => ({
  StackScreen: ({ children }: { children: React.ReactNode }) => children,
}));

const mockAdd = jest.fn();
const mockRemove = jest.fn();
const mockRefetch = jest.fn();
const mockState = { board: null as PodMediaBoard | null, isLoading: false, error: '', busy: false };
jest.mock('@/hooks/usePodMediaBoard', () => ({
  usePodMediaBoard: () => ({
    ...mockState,
    refetch: mockRefetch,
    add: mockAdd,
    remove: mockRemove,
  }),
}));

const mockShare = jest.fn();
const mockCopy = jest.fn();
jest.mock('@/hooks/usePodLinkActions', () => ({
  usePodMediaLinkActions: () => ({ share: mockShare, copy: mockCopy }),
}));

jest.mock('@/components/create-pod/MediaUploadField', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    MediaUploadField: ({
      onChange,
      appearance,
    }: {
      onChange: (text: string) => void;
      appearance?: string;
    }) => (
      <>
        <Text testID="field-appearance">{appearance}</Text>
        <Text testID="field-pick" onPress={() => onChange(' https://cdn/x.jpg \n')}>
          pick
        </Text>
        <Text testID="field-clear" onPress={() => onChange('  \n')}>
          clear
        </Text>
      </>
    ),
  };
});

const item = (over: Partial<PodMediaItem>): PodMediaItem => ({
  url: 'https://cdn/a.jpg',
  type: 'IMAGE',
  source: 'HOST',
  uploaded_by_id: 'u1',
  uploaded_by_name: 'Asha Rao',
  mine: true,
  can_remove: true,
  ...over,
});

const board = (over: Partial<PodMediaBoard> = {}): PodMediaBoard => ({
  pod_id: 'pod-1',
  pod_title: 'Sunset Jam',
  viewer: 'HOST',
  can_upload: true,
  is_cancelled: false,
  count: 2,
  items: [item({}), item({ url: 'https://cdn/b.jpg', source: 'GUEST', uploaded_by_name: 'Ravi' })],
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockAdd.mockResolvedValue(undefined);
  mockRemove.mockResolvedValue(undefined);
  mockShare.mockResolvedValue(undefined);
  mockCopy.mockRejectedValue(new Error('dismissed'));
  Object.assign(mockState, { board: board(), isLoading: false, error: '', busy: false });
});

describe('PodMediaScreen', () => {
  it('shows the host the share rows and who added each tile', () => {
    renderWithProviders(<PodMediaScreen />);
    expect(screen.getByText('Sunset Jam')).toBeOnTheScreen();
    expect(screen.getByText('2 on this pod')).toBeOnTheScreen();
    expect(screen.getByText('Host')).toBeOnTheScreen();
    expect(screen.getByText('Guest')).toBeOnTheScreen();
    expect(screen.getByText('Added by Asha Rao')).toBeOnTheScreen();
    expect(screen.getByText('Added by Ravi')).toBeOnTheScreen();
    expect(screen.getByTestId('field-appearance')).toHaveTextContent('button');
    fireEvent.press(screen.getByTestId('pod-media-share'));
    fireEvent.press(screen.getByTestId('pod-media-copy'));
    const target = { id: 'pod-1', pod_title: 'Sunset Jam' };
    expect(mockShare).toHaveBeenCalledWith(target);
    expect(mockCopy).toHaveBeenCalledWith(target);
  });

  it('sends picked media to the pod, ignores an empty pick and removes a tile', () => {
    renderWithProviders(<PodMediaScreen />);
    fireEvent.press(screen.getByTestId('field-clear'));
    expect(mockAdd).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('field-pick'));
    expect(mockAdd).toHaveBeenCalledWith(['https://cdn/x.jpg']);
    fireEvent.press(screen.getByTestId('pod-media-remove-https://cdn/a.jpg'));
    expect(mockRemove).toHaveBeenCalledWith('https://cdn/a.jpg');
  });

  it('locks removal while a write is running and shows its error', () => {
    mockState.busy = true;
    mockState.error = 'Could not save';
    renderWithProviders(<PodMediaScreen />);
    expect(screen.getByText('Saving to this pod…')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-media-write-error')).toHaveTextContent('Could not save');
    fireEvent.press(screen.getByTestId('pod-media-remove-https://cdn/a.jpg'));
    expect(mockRemove).not.toHaveBeenCalled();
  });

  it('gives someone not invited to a cancelled pod the reasons and no controls', () => {
    mockState.board = board({
      viewer: 'NONE',
      can_upload: false,
      is_cancelled: true,
      count: 0,
      items: [],
    });
    renderWithProviders(<PodMediaScreen />);
    expect(screen.getByTestId('pod-media-not-invited')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-media-cancelled')).toBeOnTheScreen();
    expect(screen.getByTestId('pod-media-empty')).toBeOnTheScreen();
    expect(screen.queryByTestId('field-pick')).toBeNull();
    expect(screen.queryByTestId('pod-media-share')).toBeNull();
  });

  it('offers a retry when the pod could not be opened', () => {
    mockState.board = null;
    renderWithProviders(<PodMediaScreen />);
    fireEvent.press(screen.getByTestId('pod-media-retry'));
    expect(mockRefetch).toHaveBeenCalledTimes(1);
  });

  it('shows neither the board nor an error while loading', () => {
    Object.assign(mockState, { board: null, isLoading: true });
    renderWithProviders(<PodMediaScreen />);
    expect(screen.queryByTestId('pod-media-error')).toBeNull();
    expect(screen.queryByText('Sunset Jam')).toBeNull();
  });
});
