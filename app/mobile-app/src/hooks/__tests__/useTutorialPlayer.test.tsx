import { act, renderHook } from '@testing-library/react-native';
import { useVideoPlayer } from 'expo-video';

import { fakePlayer } from '@/utils/__mocks__/tutorial-fixture';
import { useTutorialPlayer } from '@/hooks/useTutorialPlayer';

const mockUsePlayer = useVideoPlayer as jest.Mock;
let player: ReturnType<typeof fakePlayer>;

beforeEach(() => {
  player = fakePlayer();
  mockUsePlayer.mockImplementation((_source: string, setup?: (p: unknown) => void) => {
    setup?.(player);
    return player;
  });
});

interface Props {
  isActive: boolean;
  muted: boolean;
  rate?: number;
  url?: string;
}

const ACTIVE: Props = { isActive: true, muted: true };

function setup(initial: Props = ACTIVE) {
  const onStarted = jest.fn();
  const onWatched = jest.fn();
  const view = renderHook(
    (props: Props) =>
      useTutorialPlayer({
        url: 'https://ik.imagekit.io/d/a.mp4',
        onStarted,
        onWatched,
        rate: 1,
        ...props,
      }),
    { initialProps: initial },
  );
  return { ...view, onStarted, onWatched };
}

describe('useTutorialPlayer', () => {
  it('plays the stored file once through, muted at first', () => {
    setup();
    expect(mockUsePlayer.mock.calls[0][0]).toContain('tr=orig-true');
    expect(player.loop).toBe(false);
    expect(player.muted).toBe(true);
    expect(player.play).toHaveBeenCalledTimes(1);
  });

  it('is made with the sound already on, so Android never leaves it silent', () => {
    setup({ isActive: true, muted: false });
    const made = fakePlayer();
    mockUsePlayer.mock.calls.at(-1)?.[1](made);
    expect(made.muted).toBe(false);
  });

  it('puts the volume back when something lowered it, but not while muted', () => {
    const { rerender } = setup({ isActive: true, muted: false });
    player.volume = 0;
    act(() => player.emit('volumeChange', { volume: 0 }));
    expect(player.volume).toBe(1);
    act(() => player.emit('volumeChange', { volume: 1 }));
    expect(player.volume).toBe(1);
    rerender({ isActive: true, muted: true });
    player.volume = 0;
    act(() => player.emit('volumeChange', { volume: 0 }));
    expect(player.volume).toBe(0);
    rerender({ isActive: true, muted: false });
    expect(player.volume).toBe(1);
  });

  it('follows the sound switch', () => {
    const { rerender } = setup();
    rerender({ isActive: true, muted: false });
    expect(player.muted).toBe(false);
  });

  it('plays at the chosen speed, and changes it on the fly', () => {
    const { rerender } = setup({ ...ACTIVE, rate: 0.75 });
    expect(player.playbackRate).toBe(0.75);
    rerender({ ...ACTIVE, rate: 1.5 });
    expect(player.playbackRate).toBe(1.5);
  });

  it('reports how much past the playhead has loaded, and none when the player does not say', () => {
    const { result } = setup();
    player.duration = 100;
    act(() => player.emit('timeUpdate', { currentTime: 10, bufferedPosition: 40 }));
    expect(result.current.buffered).toBe(0.4);
    act(() => player.emit('timeUpdate', { currentTime: 20 }));
    expect(result.current.buffered).toBe(0);
  });

  it('pauses and stops listening when its card leaves the screen', () => {
    const { rerender } = setup();
    expect(player.listening()).toBe(5);
    rerender({ isActive: false, muted: true });
    expect(player.pause).toHaveBeenCalledTimes(1);
    expect(player.listening()).toBe(0);
  });

  it('starts once the source is ready, and shows loading and failure', () => {
    const { result } = setup();
    act(() => player.emit('statusChange', { status: 'loading' }));
    expect(result.current.buffering).toBe(true);
    player.duration = 120;
    act(() => player.emit('statusChange', { status: 'readyToPlay' }));
    expect(player.play).toHaveBeenCalledTimes(2);
    expect(result.current).toMatchObject({ buffering: false, failed: false, duration: 120 });
    act(() => player.emit('statusChange', { status: 'error' }));
    expect(result.current.failed).toBe(true);
  });

  it('pauses on a tap and stays paused when the source reports ready again', () => {
    const { result } = setup();
    player.playing = true;
    act(() => player.emit('playingChange', { isPlaying: true }));
    expect(result.current.playing).toBe(true);
    act(() => result.current.toggle());
    expect(player.pause).toHaveBeenCalledTimes(1);
    player.playing = false;
    act(() => player.emit('playingChange', { isPlaying: false }));
    expect(result.current.playing).toBe(false);
    const plays = player.play.mock.calls.length;
    act(() => player.emit('statusChange', { status: 'readyToPlay' }));
    expect(player.play).toHaveBeenCalledTimes(plays);
    act(() => result.current.toggle());
    expect(player.play).toHaveBeenCalledTimes(plays + 1);
    expect(player.replay).not.toHaveBeenCalled();
  });

  it('reports a start at three seconds and a watch at 90%', () => {
    const { onStarted, onWatched, result } = setup();
    player.duration = 100;
    act(() => player.emit('timeUpdate', { currentTime: 2 }));
    expect(onStarted).not.toHaveBeenCalled();
    act(() => player.emit('timeUpdate', { currentTime: 4 }));
    expect(onStarted).toHaveBeenCalled();
    expect(onWatched).not.toHaveBeenCalled();
    act(() => player.emit('timeUpdate', { currentTime: 90 }));
    expect(onWatched).toHaveBeenCalled();
    expect(result.current).toMatchObject({ position: 90, duration: 100 });
  });

  it('reads an unknown length as none', () => {
    const { result } = setup();
    player.duration = Number.NaN;
    act(() => player.emit('timeUpdate', { currentTime: 1 }));
    expect(result.current.duration).toBe(0);
  });

  it('ends once, counts the watch and starts over on the next tap', () => {
    const { result, onWatched } = setup();
    act(() => player.emit('playToEnd'));
    expect(result.current.ended).toBe(true);
    expect(onWatched).toHaveBeenCalledTimes(1);
    act(() => result.current.toggle());
    expect(player.replay).toHaveBeenCalledTimes(1);
    act(() => player.emit('playingChange', { isPlaying: true }));
    expect(result.current.ended).toBe(false);
  });

  it('loads a failed video again on a tap, and says so when that fails too', async () => {
    const { result } = setup();
    act(() => player.emit('statusChange', { status: 'error' }));
    await act(async () => result.current.toggle());
    expect(player.replaceAsync).toHaveBeenCalledWith(expect.stringContaining('tr=orig-true'));
    expect(result.current.failed).toBe(false);
    act(() => player.emit('statusChange', { status: 'error' }));
    player.replaceAsync.mockRejectedValueOnce(new Error('down'));
    await act(async () => result.current.toggle());
    expect(result.current.failed).toBe(true);
    expect(player.pause).not.toHaveBeenCalled();
  });

  describe('another language', () => {
    const HI = 'https://ik.imagekit.io/d/hi.mp4';
    const EN = 'https://ik.imagekit.io/d/a.mp4';

    it('carries on from the same second, and ignores the new file starting up', async () => {
      const { result, rerender } = setup();
      player.currentTime = 20;
      act(() => player.emit('timeUpdate', { currentTime: 20 }));
      await act(async () => rerender({ ...ACTIVE, url: HI }));
      expect(mockUsePlayer.mock.calls.at(-1)?.[0]).toContain('/a.mp4');
      expect(player.pause).toHaveBeenCalledTimes(1);
      expect(player.replaceAsync).toHaveBeenCalledWith(expect.stringContaining('/hi.mp4'));
      expect(player.currentTime).toBe(20);
      expect(player.play).toHaveBeenCalledTimes(2);
      expect(result.current.buffering).toBe(true);
      act(() => player.emit('timeUpdate', { currentTime: 0 }));
      expect(result.current.position).toBe(20);
      // iOS takes a seek only once the new file is ready.
      player.currentTime = 0;
      act(() => player.emit('statusChange', { status: 'readyToPlay' }));
      expect(player.currentTime).toBe(20);
      act(() => player.emit('playingChange', { isPlaying: true }));
      expect(result.current.buffering).toBe(false);
      act(() => player.emit('timeUpdate', { currentTime: 20.5 }));
      expect(result.current.position).toBe(20.5);
      player.currentTime = 21;
      act(() => player.emit('statusChange', { status: 'readyToPlay' }));
      expect(player.currentTime).toBe(21);
    });

    it('stays paused when the member paused it', async () => {
      const { result, rerender } = setup();
      player.playing = true;
      act(() => result.current.toggle());
      await act(async () => rerender({ ...ACTIVE, url: HI }));
      expect(player.play).toHaveBeenCalledTimes(1);
    });

    it('starts over when the video had ended', async () => {
      const { result, rerender } = setup();
      player.currentTime = 60;
      act(() => player.emit('playToEnd'));
      await act(async () => rerender({ ...ACTIVE, url: HI }));
      expect(player.currentTime).toBe(0);
      expect(result.current.ended).toBe(false);
      expect(player.play).toHaveBeenCalledTimes(2);
    });

    it('keeps the first place when the language is changed again before it has loaded', async () => {
      const { result, rerender } = setup();
      player.currentTime = 60;
      act(() => player.emit('timeUpdate', { currentTime: 60 }));
      act(() => player.emit('playToEnd'));
      await act(async () => rerender({ ...ACTIVE, url: HI }));
      expect(result.current.position).toBe(0);
      // What the emptied player still answers while the new file loads.
      player.currentTime = 60;
      await act(async () => rerender({ ...ACTIVE, url: EN }));
      expect(player.currentTime).toBe(0);
      expect(result.current.position).toBe(0);
    });

    it('does not start a card that is off the screen', async () => {
      const { rerender } = setup({ isActive: false, muted: true });
      await act(async () => rerender({ isActive: false, muted: true, url: HI }));
      expect(player.replaceAsync).toHaveBeenCalledTimes(1);
      expect(player.play).not.toHaveBeenCalled();
    });

    it('lets the newest pick win when two loads overlap', async () => {
      let first: () => void = () => undefined;
      player.replaceAsync.mockReturnValueOnce(new Promise<void>((resolve) => (first = resolve)));
      const { rerender } = setup();
      rerender({ ...ACTIVE, url: HI });
      await act(async () => rerender({ ...ACTIVE, url: EN }));
      const plays = player.play.mock.calls.length;
      player.currentTime = 33;
      await act(async () => first());
      expect(player.currentTime).toBe(33);
      expect(player.play).toHaveBeenCalledTimes(plays);
    });

    it('says so when the other language cannot be loaded', async () => {
      player.replaceAsync.mockRejectedValueOnce(new Error('down'));
      const { result, rerender } = setup();
      await act(async () => rerender({ ...ACTIVE, url: HI }));
      expect(result.current).toMatchObject({ failed: true, buffering: false });
    });
  });

  it('moves to where the bar is dragged', () => {
    const { result } = setup();
    act(() => player.emit('playToEnd'));
    act(() => result.current.seek(42));
    expect(player.currentTime).toBe(42);
    expect(result.current).toMatchObject({ position: 42, ended: false });
  });
});
