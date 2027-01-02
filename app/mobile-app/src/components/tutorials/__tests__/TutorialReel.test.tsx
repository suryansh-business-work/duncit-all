import { act, fireEvent, screen } from '@testing-library/react-native';
import { useVideoPlayer } from 'expo-video';
import { useState } from 'react';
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
  look: { topicLabel?: string; soundOn?: boolean; height?: number } = {},
) {
  const on = handlers();
  function Reel() {
    const [textOpen, setTextOpen] = useState(false);
    return (
      <TutorialReel
        item={tutorialItem(over)}
        options={options}
        topicLabel={look.topicLabel ?? 'Joining pods'}
        width={390}
        height={look.height ?? 600}
        isActive
        soundOn={look.soundOn ?? false}
        language=""
        prefs={{
          captions: null,
          setCaptions: jest.fn(),
          audio: null,
          setAudio: jest.fn(),
          rate: 1,
          setRate: jest.fn(),
          textOpen,
          setTextOpen,
        }}
        {...on}
      />
    );
  }
  renderWithProviders(<Reel />);
  return on;
}

const toggle = () => screen.getByTestId('tutorial-toggle-t1');

describe('the video', () => {
  it('fills the bare space around the video with a foggy copy of its cover', () => {
    setup({ thumbnail_url: 'https://ik.imagekit.io/duncit/a.jpg' });
    expect(screen.getByTestId('tutorial-backdrop')).toBeOnTheScreen();
  });

  it('keeps a plain card when the video has no cover', () => {
    setup({ thumbnail_url: '' });
    expect(screen.queryByTestId('tutorial-backdrop')).toBeNull();
  });

  it('is never cropped', () => {
    setup();
    expect(screen.getByTestId('tutorial-video-t1')).toHaveProp('contentFit', 'contain');
  });

  it('starts at the very top, with the free space of a tall phone under it', () => {
    setup({}, DEFAULT_TUTORIAL_OPTIONS, { height: 800 });
    expect(screen.getByTestId('tutorial-video-t1')).toHaveStyle({
      top: 0,
      width: 390,
      height: 390 * (16 / 9),
    });
  });

  it('never runs past a short card', () => {
    setup();
    expect(screen.getByTestId('tutorial-video-t1')).toHaveStyle({ top: 0, height: 600 });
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
    setup();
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

describe('the text', () => {
  const arrow = () => screen.getByTestId('tutorial-more-text-t1');

  it('is just the title until the arrow opens it, and gets small again', () => {
    setup();
    expect(arrow()).toHaveProp('aria-label', 'Join a pod, More');
    expect(arrow()).toHaveProp('aria-expanded', false);
    expect(screen.getByText('Join a pod')).toHaveProp('numberOfLines', 1);
    expect(screen.queryByText('Open a pod and tap Join.')).toBeNull();
    expect(screen.queryByText('Joining pods')).toBeNull();
    fireEvent.press(arrow());
    expect(arrow()).toHaveProp('aria-label', 'Join a pod, Less');
    expect(arrow()).toHaveProp('aria-expanded', true);
    expect(screen.getByText('Join a pod')).not.toHaveProp('numberOfLines', 1);
    expect(screen.getByText('Open a pod and tap Join.')).toBeOnTheScreen();
    expect(screen.getByText('Joining pods')).toBeOnTheScreen();
    expect(screen.queryByTestId('tutorial-watched-badge')).toBeNull();
    fireEvent.press(arrow());
    expect(screen.queryByText('Open a pod and tap Join.')).toBeNull();
  });

  it('shows the watched badge without a topic or a description', () => {
    setup({ watched_by_me: true, description: '' }, DEFAULT_TUTORIAL_OPTIONS, { topicLabel: '' });
    fireEvent.press(arrow());
    expect(screen.getByTestId('tutorial-watched-badge')).toBeOnTheScreen();
    expect(screen.queryByText('Joining pods')).toBeNull();
    expect(screen.queryByText('Open a pod and tap Join.')).toBeNull();
  });

  it('opens to the title alone when that is all it has', () => {
    setup({ description: '' }, DEFAULT_TUTORIAL_OPTIONS, { topicLabel: '' });
    fireEvent.press(arrow());
    expect(screen.queryByTestId('tutorial-watched-badge')).toBeNull();
    expect(screen.getByText('Join a pod')).toBeOnTheScreen();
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
    expect(screen.getByText('4')).toBeOnTheScreen();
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
