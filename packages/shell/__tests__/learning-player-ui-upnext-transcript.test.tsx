/**
 * What follows a finished video (the Up next card with its countdown) and the
 * transcript panel (search, click to seek, the line being said followed).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LearningTranscript from '../src/learning-player/LearningTranscriptPanel';
import LearningUpNext, { UP_NEXT_SECONDS } from '../src/learning-player/LearningUpNext';

describe('LearningUpNext', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const tick = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  const mount = (over: Partial<{ title: string; thumbnail: string; autoplay: boolean }> = {}) => {
    const handlers = { onPlayNext: vi.fn(), onCancel: vi.fn(), onReplay: vi.fn() };
    const view = render(<LearningUpNext autoplay {...over} {...handlers} />);
    return { ...view, ...handlers };
  };

  it('is a dialog that shows the next video with its countdown and its three buttons', () => {
    const { container } = mount({ title: 'Set your menu', thumbnail: 'https://cdn.test/next.jpg' });
    expect(screen.getByRole('dialog', { name: 'Up next' })).toBeInTheDocument();
    expect(screen.getByText('Set your menu')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn.test/next.jpg');
    expect(screen.getByText(`Playing in ${UP_NEXT_SECONDS}`)).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
    for (const name of ['Play now', 'Cancel', 'Watch again']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
  });

  it('says "Next video" and shows no picture when it has neither a title nor a thumbnail', () => {
    const { container } = mount();
    expect(screen.getByText('Next video')).toBeInTheDocument();
    expect(container.querySelector('img')).not.toBeInTheDocument();
  });

  it('counts down once a second and fills the bar as it goes', () => {
    mount();
    tick(2000);
    expect(screen.getByText('Playing in 3')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '40');
  });

  it('plays the next video exactly once, when the countdown runs out', () => {
    const { onPlayNext } = mount();
    tick(UP_NEXT_SECONDS * 1000 - 1);
    expect(onPlayNext).not.toHaveBeenCalled();

    tick(1);
    expect(onPlayNext).toHaveBeenCalledTimes(1);

    tick(10_000);
    expect(onPlayNext).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Playing in 0')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '100');
  });

  it('does not play again when its parent hands it a new callback after it has played', () => {
    const { rerender, onPlayNext, onCancel, onReplay } = mount();
    tick(UP_NEXT_SECONDS * 1000);
    expect(onPlayNext).toHaveBeenCalledTimes(1);

    const another = vi.fn();
    rerender(<LearningUpNext autoplay onPlayNext={another} onCancel={onCancel} onReplay={onReplay} />);
    tick(3000);
    expect(another).not.toHaveBeenCalled();
    expect(onPlayNext).toHaveBeenCalledTimes(1);
  });

  it('waits for a tap when autoplay is off: no countdown, no Cancel, nothing plays by itself', () => {
    const { onPlayNext } = mount({ autoplay: false });
    tick(20_000);
    expect(onPlayNext).not.toHaveBeenCalled();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Playing in/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play now' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Watch again' })).toBeInTheDocument();
  });

  it('stops counting when autoplay is turned off part-way', () => {
    const { rerender, onPlayNext, onCancel, onReplay } = mount();
    tick(3000);
    rerender(<LearningUpNext autoplay={false} onPlayNext={onPlayNext} onCancel={onCancel} onReplay={onReplay} />);
    tick(10_000);
    expect(onPlayNext).not.toHaveBeenCalled();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('plays the next video at once on Play now', () => {
    const { onPlayNext } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Play now' }));
    expect(onPlayNext).toHaveBeenCalledTimes(1);
  });

  it('cancels on Cancel without playing', () => {
    const { onCancel, onPlayNext } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onPlayNext).not.toHaveBeenCalled();
  });

  it('replays on Watch again', () => {
    const { onReplay, onPlayNext } = mount();
    fireEvent.click(screen.getByRole('button', { name: 'Watch again' }));
    expect(onReplay).toHaveBeenCalledTimes(1);
    expect(onPlayNext).not.toHaveBeenCalled();
  });

  it('stops its clock when it goes away, so nothing plays after the card is gone', () => {
    const { unmount, onPlayNext } = mount();
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    vi.advanceTimersByTime(10_000);
    expect(onPlayNext).not.toHaveBeenCalled();
  });
});

describe('LearningTranscript', () => {
  afterEach(() => vi.restoreAllMocks());

  const CUES = [
    { start_ms: 0, end_ms: 2000, text: 'Open the Venue Studio' },
    { start_ms: 2000, end_ms: 5000, text: 'Pick your venue and open Studio settings' },
    { start_ms: 5000, end_ms: 9000, text: 'Save the hours' },
  ];

  const mount = (over: Partial<{ cues: typeof CUES; position: number }> = {}) => {
    const onSeek = vi.fn();
    const view = render(<LearningTranscript cues={over.cues ?? CUES} position={over.position ?? 3} onSeek={onSeek} />);
    return { ...view, onSeek };
  };
  const list = () => screen.getByRole('list', { name: 'Transcript' });
  const rows = () => within(list()).getAllByRole('button');
  const search = () => screen.getByRole('textbox', { name: 'Search the transcript' });

  it('lists every line with the time it is said at, under a heading', () => {
    mount();
    expect(screen.getByRole('heading', { name: 'Transcript' })).toBeInTheDocument();
    const lines = rows();
    expect(lines).toHaveLength(3);
    expect(lines[0]).toHaveTextContent('0:00');
    expect(lines[0]).toHaveTextContent('Open the Venue Studio');
    expect(lines[2]).toHaveTextContent('0:05');
    expect(lines[2]).toHaveTextContent('Save the hours');
  });

  it('marks the line being said, and moves the mark as the video plays', () => {
    const { rerender, onSeek } = mount({ position: 3 });
    const current = () => rows().filter((row) => row.getAttribute('aria-current') === 'true');
    expect(current()).toHaveLength(1);
    expect(current()[0]).toHaveTextContent('Pick your venue');

    rerender(<LearningTranscript cues={CUES} position={7} onSeek={onSeek} />);
    expect(current()).toHaveLength(1);
    expect(current()[0]).toHaveTextContent('Save the hours');
  });

  it.each([
    ['before the first line', 0, [{ start_ms: 1000, end_ms: 2000, text: 'Late start' }]],
    ['after the last line', 100, CUES],
  ])('marks no line %s', (_when, position, cues) => {
    mount({ position, cues });
    expect(rows().some((row) => row.hasAttribute('aria-current'))).toBe(false);
  });

  it('seeks to the second a line starts at when it is clicked', async () => {
    const { onSeek } = mount();
    await userEvent.click(rows()[2] as HTMLElement);
    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(5);
  });

  it('narrows to the lines that match the search, in any case, and marks the match', async () => {
    const { container } = mount();
    await userEvent.type(search(), 'STUDIO');

    expect(rows()).toHaveLength(2);
    const marks = Array.from(container.querySelectorAll('mark'));
    expect(marks.map((mark) => mark.textContent)).toEqual(['Studio', 'Studio']);
  });

  it('seeks from a line it found by searching', async () => {
    const { onSeek } = mount();
    await userEvent.type(search(), 'hours');
    expect(rows()).toHaveLength(1);
    await userEvent.click(rows()[0] as HTMLElement);
    expect(onSeek).toHaveBeenCalledWith(5);
  });

  it('shows no line when nothing matches, and every line again when the search is cleared', async () => {
    mount();
    await userEvent.type(search(), 'zzz');
    expect(screen.queryAllByRole('button')).toHaveLength(0);

    await userEvent.clear(search());
    expect(rows()).toHaveLength(3);
  });

  it('treats a search of spaces as no search', async () => {
    const { container } = mount();
    await userEvent.type(search(), '   ');
    expect(rows()).toHaveLength(3);
    expect(container.querySelectorAll('mark')).toHaveLength(0);
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('says nothing about matches until something is searched for', () => {
    mount();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('counts the matches, with the right plural', async () => {
    mount();
    await userEvent.type(search(), 'hours');
    expect(screen.getByRole('status')).toHaveTextContent('1 match');
    expect(screen.getByRole('status')).not.toHaveTextContent('1 matches');

    await userEvent.clear(search());
    await userEvent.type(search(), 'studio');
    expect(screen.getByRole('status')).toHaveTextContent('2 matches');

    await userEvent.clear(search());
    await userEvent.type(search(), 'zzz');
    expect(screen.getByRole('status')).toHaveTextContent('0 matches');
  });

  it('says there is no transcript yet when there are no lines, and draws no list', () => {
    mount({ cues: [] });
    expect(screen.getByText('There is no transcript for this video yet.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(search()).toBeInTheDocument();
  });

  describe('following the line being said', () => {
    const layout = (offsetTop: number, offsetHeight: number, clientHeight: number) => {
      vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(offsetTop);
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(offsetHeight);
      vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(clientHeight);
    };

    it('scrolls its own list so a line below the view comes to the middle', () => {
      layout(300, 40, 100);
      mount({ position: 3 });
      expect(list().scrollTop).toBe(270);
    });

    it('scrolls back up to a line above the view, never past the top', () => {
      layout(10, 20, 100);
      const { rerender, onSeek } = mount({ position: 100 });
      list().scrollTop = 50;

      rerender(<LearningTranscript cues={CUES} position={3} onSeek={onSeek} />);
      expect(list().scrollTop).toBe(0);
    });

    it('leaves the list where it is when the line is already in view', () => {
      layout(30, 20, 100);
      const { rerender, onSeek } = mount({ position: 100 });
      list().scrollTop = 20;

      rerender(<LearningTranscript cues={CUES} position={3} onSeek={onSeek} />);
      expect(list().scrollTop).toBe(20);
    });
  });
});
