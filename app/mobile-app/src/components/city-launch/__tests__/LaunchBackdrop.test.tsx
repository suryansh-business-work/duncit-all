import { act, screen } from '@testing-library/react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { renderWithProviders } from '@/utils/test-utils';

import { LaunchBackdrop } from '../LaunchBackdrop';

let mockStill = false;
jest.mock('@/hooks/useReduceMotion', () => ({ useReduceMotion: () => mockStill }));

const mockPlay = jest.fn();
const mockRemove = jest.fn();
let mockStatus: (event: { status: string }) => void = () => undefined;
jest.mock('expo-video', () => {
  const { View } = jest.requireActual('react-native');
  return {
    VideoView: ({ testID }: { testID: string }) => <View testID={testID} />,
    useVideoPlayer: (_source: string, setup: (player: object) => void) => {
      const player = {
        play: mockPlay,
        addListener: (_name: string, listener: typeof mockStatus) => {
          mockStatus = listener;
          return { remove: mockRemove };
        },
      };
      setup(player);
      return player;
    },
  };
});

const show = (videoUrl = 'https://cdn.duncit.test/city.mp4') =>
  renderWithProviders(
    <LaunchBackdrop videoUrl={videoUrl} imageUrl="https://cdn.duncit.test/city.jpg" testID="bg" />,
  );

beforeEach(() => {
  mockStill = false;
  mockPlay.mockClear();
});

it('grounds the words at 60% or more of near-black from top to foot, enough on a white frame', () => {
  const { UNSAFE_getByType } = show();
  const colors = UNSAFE_getByType(LinearGradient).props.colors as string[];
  const strengths = colors.map((colour) => Number(colour.slice(colour.lastIndexOf(',') + 1, -1)));
  expect(Math.min(...strengths)).toBeGreaterThanOrEqual(0.6);
});

it('plays the video over its picture, and again once it is ready', () => {
  show();
  expect(screen.getByTestId('bg-image', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('bg-video', { includeHiddenElements: true })).toBeTruthy();
  const played = mockPlay.mock.calls.length;
  act(() => mockStatus({ status: 'readyToPlay' }));
  expect(mockPlay.mock.calls.length).toBe(played + 1);
});

it('leaves the picture alone when the video cannot be opened', () => {
  show();
  act(() => mockStatus({ status: 'error' }));
  expect(screen.queryByTestId('bg-video', { includeHiddenElements: true })).toBeNull();
  expect(screen.getByTestId('bg-image', { includeHiddenElements: true })).toBeTruthy();
});

it('shows the picture alone to someone who asked for less motion', () => {
  mockStill = true;
  show();
  expect(screen.queryByTestId('bg-video', { includeHiddenElements: true })).toBeNull();
});
