import { act, fireEvent, screen } from '@testing-library/react-native';
import { useVideoPlayer } from 'expo-video';
import { DEFAULT_TUTORIAL_OPTIONS } from '@duncit/utils';

import { TutorialReel } from '@/components/tutorials/TutorialReel';
import { renderWithProviders } from '@/utils/test-utils';
import { fakePlayer, tutorialItem } from '@/utils/__mocks__/tutorial-fixture';

// Subtitles never arrive here (TutorialPlayerControls.test covers them), so nothing updates after a test ends.
jest.mock('@/services/graphql.client', () => ({
  graphqlRequest: jest.fn(() => new Promise(() => undefined)),
}));

const mockUsePlayer = useVideoPlayer as jest.Mock;
let player: ReturnType<typeof fakePlayer>;

beforeEach(() => {
  player = fakePlayer();
  mockUsePlayer.mockImplementation((_source: string, setup?: (p: unknown) => void) => {
    setup?.(player);
    return player;
  });
});

const handlers = () => ({
  onToggleSound: jest.fn(),
  onLike: jest.fn(),
  onComment: jest.fn(),
  onShare: jest.fn(),
  onMore: jest.fn(),
  onStarted: jest.fn(),
  onWatched: jest.fn(),
});

function setup(
  over: Partial<Parameters<typeof tutorialItem>[0]> = {},
  options = DEFAULT_TUTORIAL_OPTIONS,
  look: { topicLabel?: string; soundOn?: boolean } = {},
) {
  const on = handlers();
  renderWithProviders(
    <TutorialReel
      item={tutorialItem(over)}
      options={options}
      topicLabel={look.topicLabel ?? 'Joining pods'}
      width={390}
      height={600}
      isActive
      soundOn={look.soundOn ?? false}
      prefs={{ captions: null, setCaptions: jest.fn(), rate: 1, setRate: jest.fn() }}
      {...on}
    />,
  );
  return on;
}

const toggle = () => screen.getByTestId('tutorial-toggle-t1');

describe('the video', () => {
  it('is never cropped', () => {
    setup();
    expect(screen.getByTestId('tutorial-video-t1')).toHaveProp('contentFit', 'contain');
  });

  it('says whether a tap plays, pauses or starts it over', () => {
    setup();
    expect(toggle()).toHaveProp('aria-label', 'Play');
    act(() => player.emit('playingChange', { isPlaying: true }));
    expect(toggle()).toHaveProp('aria-label', 'Pause');
    player.playing = true;
    fireEvent.press(toggle());
    expect(player.pause).toHaveBeenCalledTimes(1);
    act(() => player.emit('playToEnd'));
    expect(toggle()).toHaveProp('aria-label', 'Watch again');
  });

  it('shows loading and a failure in words', () => {
    setup({ thumbnail_url: '' });
    act(() => player.emit('statusChange', { status: 'loading' }));
    expect(screen.queryByText("This video couldn't be played.")).toBeNull();
    act(() => player.emit('statusChange', { status: 'error' }));
    expect(screen.getByText("This video couldn't be played.")).toBeOnTheScreen();
    expect(toggle()).toHaveProp('aria-label', 'Try again');
  });
});

describe('the seek bar', () => {
  it('shows the saved length until the file is read, then the real one', () => {
    setup();
    expect(screen.getByTestId('tutorial-time-t1')).toHaveTextContent('0:00 / 2:05');
    player.duration = 60;
    act(() => player.emit('timeUpdate', { currentTime: 15 }));
    expect(screen.getByTestId('tutorial-time-t1')).toHaveTextContent('0:15 / 1:00');
  });

  it('moves the video, and treats an empty answer as the start', () => {
    setup();
    const slider = screen.UNSAFE_getByProps({ testID: 'tutorial-seek-t1' });
    act(() => slider.props.onValueChange([30]));
    expect(player.currentTime).toBe(30);
    act(() => slider.props.onValueChange([]));
    expect(player.currentTime).toBe(0);
  });
});

describe('the caption', () => {
  it('opens the whole description and closes it', () => {
    setup();
    const more = () => screen.getByTestId('tutorial-more-text-t1');
    expect(more()).toHaveTextContent('More');
    fireEvent.press(more());
    expect(more()).toHaveTextContent('Less');
    fireEvent.press(more());
    expect(more()).toHaveTextContent('More');
  });

  it('shows the watched badge, and nothing it does not have', () => {
    setup({ watched_by_me: true, description: '' });
    expect(screen.getByTestId('tutorial-watched-badge')).toBeOnTheScreen();
    expect(screen.queryByTestId('tutorial-more-text-t1')).toBeNull();
  });
});

describe('the actions', () => {
  it('passes each tap on', () => {
    const on = setup();
    fireEvent.press(screen.getByTestId('tutorial-like-t1'));
    fireEvent.press(screen.getByTestId('tutorial-comments-t1'));
    fireEvent.press(screen.getByTestId('tutorial-share-t1'));
    fireEvent.press(screen.getByTestId('tutorial-sound-t1'));
    fireEvent.press(screen.getByTestId('tutorial-more-t1'));
    expect(
      [on.onLike, on.onComment, on.onShare, on.onToggleSound, on.onMore].map(
        (fn) => fn.mock.calls.length,
      ),
    ).toEqual([1, 1, 1, 1, 1]);
  });

  it('say what the next tap does', () => {
    setup({ liked_by_me: true }, DEFAULT_TUTORIAL_OPTIONS, { soundOn: true, topicLabel: '' });
    expect(screen.getByTestId('tutorial-like-t1')).toHaveProp(
      'aria-label',
      'Remove like, Likes: 4',
    );
    expect(screen.getByTestId('tutorial-like-t1')).toHaveProp('aria-pressed', true);
    expect(screen.getByTestId('tutorial-sound-t1')).toHaveProp('aria-label', 'Mute');
    expect(screen.queryByText('Joining pods')).toBeNull();
  });

  it('hides what Support has switched off', () => {
    setup({}, { ...DEFAULT_TUTORIAL_OPTIONS, allow_share: false, allow_comments: false });
    expect(screen.queryByTestId('tutorial-share-t1')).toBeNull();
    expect(screen.queryByTestId('tutorial-comments-t1')).toBeNull();
    expect(screen.getByTestId('tutorial-more-t1')).toBeOnTheScreen();
  });

  it('reports a start and a watch for this video', () => {
    const on = setup();
    player.duration = 10;
    act(() => player.emit('timeUpdate', { currentTime: 9.5 }));
    expect(on.onStarted).toHaveBeenCalled();
    expect(on.onWatched).toHaveBeenCalled();
  });
});
