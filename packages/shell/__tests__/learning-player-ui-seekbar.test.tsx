/**
 * The seek bar: an ARIA slider that seeks on a click, a drag and the keys,
 * previews the time (and chapter) under the pointer, and draws what is loaded,
 * the chapter gaps and the A-B loop.
 */
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import LearningSeekBar from '../src/learning-player/LearningSeekBar';
import { NO_LOOP } from '../src/learning-player/learningTime';

type Props = ComponentProps<typeof LearningSeekBar>;

const CHAPTERS = [
  { start_sec: 0, title: 'Open the studio' },
  { start_sec: 30, title: 'Set the hours' },
  { start_sec: 75, title: 'Save' },
];

const BAR_WIDTH = 200;

function mount(over: Partial<Props> = {}) {
  const onSeek = vi.fn();
  const props: Props = {
    position: 10,
    duration: 100,
    buffered: 40,
    chapters: [],
    loop: NO_LOOP,
    onSeek,
    label: 'Seek',
    valueText: (seconds) => `${Math.floor(seconds)}s of 100s`,
    ...over,
  };
  const view = render(<LearningSeekBar {...props} />);
  const bar = screen.getByRole('slider', { name: 'Seek' });
  // jsdom has no layout: the bar is 200 px wide, from the left edge, so x / 2 is the percentage.
  bar.getBoundingClientRect = () => ({ left: 0, top: 0, right: BAR_WIDTH, bottom: 10, width: BAR_WIDTH, height: 10, x: 0, y: 0, toJSON: () => ({}) });
  return { ...view, bar, onSeek };
}

const track = (container: HTMLElement) => container.querySelector<HTMLElement>('.track') as HTMLElement;
const hoverTip = () => screen.queryByTestId('learning-seek-hover');

describe('LearningSeekBar - what a screen reader is told', () => {
  it('is a focusable slider with its range, position and spoken value', () => {
    const { bar } = mount({ position: 10.7, duration: 100.9 });
    expect(bar).toHaveAttribute('tabindex', '0');
    expect(bar).toHaveAttribute('aria-valuemin', '0');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(bar).toHaveAttribute('aria-valuenow', '10');
    expect(bar).toHaveAttribute('aria-valuetext', '10s of 100s');
    expect(bar).toHaveAttribute('aria-disabled', 'false');
  });

  it('is disabled until the length of the video is known', () => {
    const { bar, onSeek } = mount({ duration: 0, position: 0 });
    expect(bar).toHaveAttribute('aria-disabled', 'true');
    expect(bar).toHaveAttribute('aria-valuemax', '0');

    fireEvent.pointerDown(bar, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(bar, { clientX: 100, pointerId: 1 });
    fireEvent.pointerUp(bar, { clientX: 100, pointerId: 1 });
    const unhandled = fireEvent.keyDown(bar, { key: 'ArrowRight' });

    expect(onSeek).not.toHaveBeenCalled();
    expect(hoverTip()).not.toBeInTheDocument();
    expect(unhandled).toBe(true);
  });
});

describe('LearningSeekBar - clicking and dragging', () => {
  beforeEach(() => {
    Object.defineProperty(Element.prototype, 'setPointerCapture', { configurable: true, writable: true, value: vi.fn() });
  });

  afterEach(() => {
    delete (Element.prototype as { setPointerCapture?: unknown }).setPointerCapture;
  });

  it('seeks to the point clicked, once, on release, and takes the pointer while it is down', () => {
    const { bar, onSeek } = mount();
    fireEvent.pointerDown(bar, { clientX: 50, pointerId: 7 });
    expect(Element.prototype.setPointerCapture).toHaveBeenCalledWith(7);
    expect(bar).toHaveAttribute('aria-valuenow', '25');
    expect(onSeek).not.toHaveBeenCalled();

    fireEvent.pointerUp(bar, { clientX: 50, pointerId: 7 });
    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(25);
    expect(bar).toHaveAttribute('aria-valuenow', '10');
  });

  it('follows a drag and seeks to where it is let go', () => {
    const { bar, onSeek } = mount();
    fireEvent.pointerDown(bar, { clientX: 30, pointerId: 1 });
    expect(bar).toHaveAttribute('aria-valuenow', '15');

    fireEvent.pointerMove(bar, { clientX: 100, pointerId: 1 });
    expect(bar).toHaveAttribute('aria-valuenow', '50');
    expect(bar).toHaveAttribute('aria-valuetext', '50s of 100s');
    expect(onSeek).not.toHaveBeenCalled();

    fireEvent.pointerUp(bar, { clientX: 150, pointerId: 1 });
    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(75);
  });

  it('keeps a release past either end of the bar on the bar', () => {
    const { bar, onSeek } = mount();
    fireEvent.pointerDown(bar, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(bar, { clientX: 500, pointerId: 1 });
    fireEvent.pointerDown(bar, { clientX: 20, pointerId: 1 });
    fireEvent.pointerUp(bar, { clientX: -40, pointerId: 1 });
    expect(onSeek.mock.calls).toEqual([[100], [0]]);
  });

  it('drops a drag that the browser cancels', () => {
    const { bar, onSeek } = mount();
    fireEvent.pointerDown(bar, { clientX: 100, pointerId: 1 });
    fireEvent.pointerCancel(bar, { pointerId: 1 });
    expect(bar).toHaveAttribute('aria-valuenow', '10');

    fireEvent.pointerUp(bar, { clientX: 100, pointerId: 1 });
    expect(onSeek).not.toHaveBeenCalled();
  });

  it('ignores a release that has no press before it', () => {
    const { bar, onSeek } = mount();
    fireEvent.pointerUp(bar, { clientX: 100, pointerId: 1 });
    expect(onSeek).not.toHaveBeenCalled();
  });
});

describe('LearningSeekBar - the preview under the pointer', () => {
  it('shows the time over the point and takes it away when the pointer leaves', () => {
    const { bar } = mount();
    expect(hoverTip()).not.toBeInTheDocument();

    fireEvent.pointerMove(bar, { clientX: 100, pointerId: 1 });
    const tip = screen.getByTestId('learning-seek-hover');
    expect(within(tip).getByText('0:50')).toBeInTheDocument();
    expect(tip).toHaveStyle({ left: '50%' });
    expect(bar).toHaveAttribute('aria-valuenow', '10');

    fireEvent.pointerLeave(bar);
    expect(hoverTip()).not.toBeInTheDocument();
  });

  it('names the chapter the pointer is in', () => {
    const { bar } = mount({ chapters: CHAPTERS });
    fireEvent.pointerMove(bar, { clientX: 100, pointerId: 1 });
    expect(within(screen.getByTestId('learning-seek-hover')).getByText('Set the hours')).toBeInTheDocument();

    fireEvent.pointerMove(bar, { clientX: 170, pointerId: 1 });
    expect(within(screen.getByTestId('learning-seek-hover')).getByText('Save')).toBeInTheDocument();
  });

  it('shows only the time before the first chapter starts, and with no chapters', () => {
    const { bar, rerender } = mount({ chapters: [{ start_sec: 20, title: 'Later' }] });
    fireEvent.pointerMove(bar, { clientX: 20, pointerId: 1 });
    const tip = screen.getByTestId('learning-seek-hover');
    expect(tip).toHaveTextContent('0:10');
    expect(tip).not.toHaveTextContent('Later');

    rerender(<LearningSeekBar position={10} duration={100} buffered={40} chapters={[]} loop={NO_LOOP} onSeek={vi.fn()} label="Seek" valueText={() => ''} />);
    expect(screen.getByTestId('learning-seek-hover')).toHaveTextContent('0:10');
  });

  it('keeps showing the point while it is dragged', () => {
    const { bar } = mount();
    fireEvent.pointerDown(bar, { clientX: 20, pointerId: 1 });
    fireEvent.pointerMove(bar, { clientX: 120, pointerId: 1 });
    expect(screen.getByTestId('learning-seek-hover')).toHaveTextContent('1:00');
  });
});

describe('LearningSeekBar - what is drawn', () => {
  it('draws what is loaded and what is played as shares of the video', () => {
    const { container } = mount({ position: 25, buffered: 40 });
    const [loaded, played] = Array.from(track(container).children) as HTMLElement[];
    expect(loaded).toHaveStyle({ width: '40%' });
    expect(played).toHaveStyle({ width: '25%' });
  });

  it('keeps the bars inside the bar for a position or a loaded stretch past the end', () => {
    const { container } = mount({ position: 150, buffered: 400 });
    const [loaded, played] = Array.from(track(container).children) as HTMLElement[];
    expect(loaded).toHaveStyle({ width: '100%' });
    expect(played).toHaveStyle({ width: '100%' });
  });

  it('draws nothing as played or loaded while the length is unknown', () => {
    const { container } = mount({ position: 25, buffered: 40, duration: 0 });
    const [loaded, played] = Array.from(track(container).children) as HTMLElement[];
    expect(loaded).toHaveStyle({ width: '0%' });
    expect(played).toHaveStyle({ width: '0%' });
  });

  it('marks each chapter start but the first', () => {
    mount({ chapters: CHAPTERS });
    const ticks = screen.getAllByTestId('learning-chapter-tick');
    expect(ticks).toHaveLength(2);
    expect(ticks[0]).toHaveStyle({ left: '30%' });
    expect(ticks[1]).toHaveStyle({ left: '75%' });
  });

  it('draws no loop range until a loop start is set', () => {
    mount();
    expect(screen.queryByTestId('learning-loop-range')).not.toBeInTheDocument();
  });

  it('draws the loop between A and B', () => {
    mount({ loop: { a: 10, b: 30 } });
    expect(screen.getByTestId('learning-loop-range')).toHaveStyle({ left: '10%', width: '20%' });
  });

  it('draws a short marker at A while B is not set yet', () => {
    mount({ loop: { a: 10, b: null } });
    const range = screen.getByTestId('learning-loop-range');
    expect(range).toHaveStyle({ left: '10%' });
    expect(range).toHaveStyle({ width: '4px' });
  });
});

describe('LearningSeekBar - the keyboard', () => {
  it.each([
    ['ArrowRight', 15],
    ['ArrowUp', 15],
    ['ArrowLeft', 5],
    ['ArrowDown', 5],
    ['PageUp', 20],
    ['PageDown', 0],
    ['Home', 0],
    ['End', 100],
  ])('%s seeks to %s seconds from 10', (key, target) => {
    const { bar, onSeek } = mount();
    const unhandled = fireEvent.keyDown(bar, { key });
    expect(onSeek).toHaveBeenCalledTimes(1);
    expect(onSeek).toHaveBeenCalledWith(target);
    // The default (scrolling the page) was stopped.
    expect(unhandled).toBe(false);
  });

  it('does not go below the start or past the end', () => {
    const { bar, onSeek } = mount({ position: 2 });
    fireEvent.keyDown(bar, { key: 'ArrowLeft' });
    expect(onSeek).toHaveBeenLastCalledWith(0);
  });

  it('keeps the keys it uses to itself and lets the others through', () => {
    const outer = vi.fn();
    const onSeek = vi.fn();
    render(
      <div onKeyDown={outer}>
        <LearningSeekBar position={10} duration={100} buffered={0} chapters={[]} loop={NO_LOOP} onSeek={onSeek} label="Seek" valueText={() => ''} />
      </div>,
    );
    const bar = screen.getByRole('slider', { name: 'Seek' });

    fireEvent.keyDown(bar, { key: 'ArrowRight' });
    expect(outer).not.toHaveBeenCalled();

    const other = fireEvent.keyDown(bar, { key: 'a' });
    expect(outer).toHaveBeenCalledTimes(1);
    expect(other).toBe(true);
    expect(onSeek).toHaveBeenCalledTimes(1);
  });
});
