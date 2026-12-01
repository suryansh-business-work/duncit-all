import { useCallback, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { Timeline } from '../../src/pages/app-web-simulator/composition/timeline';
import type { TimelineDraft } from '../../src/pages/app-web-simulator/editor/studio/draft/useTimelineDraft';
import type { Selection } from '../../src/pages/app-web-simulator/editor/studio/edits';
import { usePlayback } from '../../src/pages/app-web-simulator/editor/studio/preview/usePlayback';
import { contentMsAt, useSeek } from '../../src/pages/app-web-simulator/editor/studio/preview/useSeek';
import { msToPx, pxToMs, snap, snapTargets, tickSeconds } from '../../src/pages/app-web-simulator/editor/studio/timeline/geometry';
import { arrowStep } from '../../src/pages/app-web-simulator/editor/studio/timeline/keys';
import TimelinePanel from '../../src/pages/app-web-simulator/editor/studio/timeline/TimelinePanel';
import { tracksOf } from '../../src/pages/app-web-simulator/editor/studio/timeline/tracks';
import { useShortcuts, type Shortcuts } from '../../src/pages/app-web-simulator/editor/studio/useShortcuts';
import { renderWithProviders } from '../testkit';
import { fakePlayer } from '../mocks/simulator-player.mock';
import { clip, fullTimeline, mediaLengths, projectOf, sound, text, timelineOf } from '../mocks/simulator-editor.mock';

const project = projectOf();

/** 60 pixels are a second, as the editor opens. */
const ZOOM = 60;

interface HostProps {
  first: Timeline;
  stage?: ReturnType<typeof fakePlayer>;
  snapping?: boolean;
}

let latest: Timeline;
let selected: Selection | null;

function Host({ first, stage, snapping = false }: Readonly<HostProps>) {
  const [timeline, setTimeline] = useState(first);
  const [selection, setSelection] = useState<Selection | null>(null);
  const apply = useCallback((change: (current: Timeline) => Timeline) => setTimeline(change), []);
  latest = timeline;
  selected = selection;
  const player = stage?.player ?? null;
  const seek = useSeek(player, timeline);
  return (
    <TimelinePanel
      draft={{ timeline, apply, media: { recordings: project.recordings, assets: project.assets } } as unknown as TimelineDraft}
      media={mediaLengths}
      player={player}
      seek={seek}
      zoom={ZOOM}
      snapping={snapping}
      selection={selection}
      onSelect={setSelection}
    />
  );
}

const block = (id: string) => screen.getByTestId(`simulator-block-${id}`);
const edge = (id: string, which: 'start' | 'end') => screen.getByTestId(`simulator-block-${id}-${which}`);

function drag(element: HTMLElement, byPx: number) {
  fireEvent.pointerDown(element, { clientX: 100, pointerId: 1 });
  fireEvent.pointerMove(element, { clientX: 100 + byPx, pointerId: 1 });
  fireEvent.pointerUp(element, { pointerId: 1 });
}

describe('drawing units', () => {
  it('turns moments into pixels and back', () => {
    expect(msToPx(1500, ZOOM)).toBe(90);
    expect(pxToMs(90, ZOOM)).toBe(1500);
    expect(tickSeconds(60)).toBe(2);
    expect(tickSeconds(1)).toBe(60);
  });

  it('draws an edge to the nearest moment within reach', () => {
    expect(snap(1100, [1000, 1180], ZOOM)).toBe(1180);
    expect(snap(1050, [1000, 1180], ZOOM)).toBe(1000);
    expect(snap(1500, [1000, 1180], ZOOM)).toBe(1500);
  });

  it('offers the ends of everything but the thing being moved', () => {
    const targets = snapTargets(fullTimeline(), { kind: 'text', id: 't1' });
    expect(targets).toEqual(expect.arrayContaining([0, 6000, 4000, 3000, 3500]));
    expect(targets).not.toContain(1000);
    expect(snapTargets(timelineOf(), { kind: 'text', id: 'gone' })).toEqual([0, 6000, 0, 4000]);
  });

  it('moves a tenth of a second by an arrow, a whole one with Shift, and nothing by another key', () => {
    expect(arrowStep({ key: 'ArrowRight', shiftKey: false })).toBe(100);
    expect(arrowStep({ key: 'ArrowLeft', shiftKey: true })).toBe(-1000);
    expect(arrowStep({ key: 'a', shiftKey: false })).toBeNull();
  });
});

describe('tracks', () => {
  const t = (key: string, options?: { vars?: Record<string, unknown> }) => (options?.vars ? `${key} ${Object.values(options.vars).join('|')}` : key);

  it('has one row for each kind of thing, sounds by what they are', () => {
    const tracks = tracksOf(fullTimeline(), project, t);
    expect(tracks.map((track) => [track.key, track.blocks.length])).toEqual([
      ['recording', 2], ['text', 1], ['zoom', 1], ['blur', 1], ['image', 1], ['voice', 1], ['music', 1], ['caption', 1], ['marker', 1],
    ]);
    expect(tracks[0].blocks[1]).toMatchObject({ start_ms: 4000, end_ms: 6000, text: 'Sign in on mWeb' });
    expect(tracks[5].blocks[0].label).toContain('line-1.mp3');
  });

  it('names what is gone, and puts what overlaps on lanes of its own', () => {
    const timeline = timelineOf({
      clips: [clip({ recording_id: 'gone' })],
      audio: [sound({ asset_id: 'gone' })],
      texts: [text({ id: 'b', start_ms: 1500, end_ms: 2500 }), text({ id: 'a' }), text({ id: 'c', start_ms: 2000, end_ms: 3000 })],
    });
    const [recordings, texts] = tracksOf(timeline, project, t);
    expect(recordings.blocks[0].text).toBe('simulatorEditor.timeline.missing');
    expect(texts.lanes).toBe(2);
    expect(texts.blocks.map((entry) => [entry.selection.id, entry.lane])).toEqual([['a', 0], ['b', 1], ['c', 0]]);
  });
});

describe('the timeline', () => {
  it('names every block with its track, its words and its time, and selects it', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    const button = screen.getByRole('button', { name: 'Text: Open the app, 0:01.0 to 0:02.0' });
    expect(button).toHaveAccessibleDescription(/left and right arrow keys/);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(selected).toEqual({ kind: 'text', id: 't1' });
  });

  it('selects what the keyboard reaches', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    fireEvent.focus(block('zoom-z1'));
    expect(selected).toEqual({ kind: 'zoom', id: 'z1' });
  });

  it('says so where a track has nothing', () => {
    renderWithProviders(<Host first={timelineOf()} />);
    expect(screen.getAllByText('Empty')).toHaveLength(8);
  });

  it('moves a block by dragging, as one change on release', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    const element = block('text-t1');
    fireEvent.pointerMove(element, { clientX: 400 });
    fireEvent.pointerDown(element, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(element, { clientX: 102, pointerId: 1 });
    fireEvent.pointerMove(element, { clientX: 160, pointerId: 1 });
    expect(latest.texts[0].start_ms).toBe(1000);
    fireEvent.pointerUp(element, { pointerId: 1 });
    expect(latest.texts[0]).toMatchObject({ start_ms: 2000, end_ms: 3000 });
  });

  it('does nothing for a press that wobbled, one let go where it began, or one that was cancelled', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    drag(block('text-t1'), 2);
    const element = block('text-t1');
    fireEvent.pointerDown(element, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(element, { clientX: 160, pointerId: 1 });
    fireEvent.pointerMove(element, { clientX: 100, pointerId: 1 });
    fireEvent.pointerUp(element, { pointerId: 1 });
    fireEvent.pointerDown(element, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(element, { clientX: 160, pointerId: 1 });
    fireEvent.pointerCancel(element, { pointerId: 1 });
    expect(latest).toEqual(fullTimeline());
  });

  it('keeps the pointer while dragging where the browser can', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    const capture = vi.fn();
    block('text-t1').setPointerCapture = capture;
    screen.getByTestId('simulator-ruler').setPointerCapture = capture;
    fireEvent.pointerDown(block('text-t1'), { clientX: 1, pointerId: 7 });
    fireEvent.pointerDown(screen.getByTestId('simulator-ruler'), { clientX: 1, pointerId: 8 });
    expect(capture).toHaveBeenCalledTimes(2);
  });

  it('moves a block by the arrow keys, and a clip by its place in the order', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    fireEvent.keyDown(block('text-t1'), { key: 'ArrowRight' });
    expect(latest.texts[0].start_ms).toBe(1100);
    fireEvent.keyDown(block('text-t1'), { key: 'ArrowLeft', shiftKey: true });
    expect(latest.texts[0].start_ms).toBe(100);
    expect(fireEvent.keyDown(block('text-t1'), { key: 'Enter' })).toBe(true);
    fireEvent.keyDown(block('clip-c1'), { key: 'ArrowRight' });
    expect(latest.clips.map((entry) => entry.id)).toEqual(['c2', 'c1']);
  });

  it('pulls either end by its handle', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    const end = edge('text-t1', 'end');
    fireEvent.pointerDown(end, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(end, { clientX: 130, pointerId: 1 });
    expect(end).toHaveAttribute('aria-valuenow', '2500');
    expect(latest.texts[0].end_ms).toBe(2000);
    fireEvent.pointerUp(end, { pointerId: 1 });
    expect(latest.texts[0].end_ms).toBe(2500);
    drag(edge('text-t1', 'start'), -30);
    expect(latest.texts[0].start_ms).toBe(500);
    fireEvent.pointerDown(end, { clientX: 100, pointerId: 1 });
    fireEvent.pointerMove(end, { clientX: 160, pointerId: 1 });
    fireEvent.pointerCancel(end, { pointerId: 1 });
    expect(latest.texts[0].end_ms).toBe(2500);
  });

  it('gives each handle a name and a range, and moves it by the keys', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    const start = screen.getByRole('slider', { name: 'Start of Text: Open the app, 0:01.0 to 0:02.0' });
    expect(start).toHaveAttribute('aria-valuemin', '0');
    expect(start).toHaveAttribute('aria-valuemax', '1900');
    expect(start).toHaveAttribute('aria-valuetext', '0:01.0');
    fireEvent.keyDown(start, { key: 'ArrowRight' });
    expect(latest.texts[0].start_ms).toBe(1100);
    fireEvent.keyDown(edge('text-t1', 'start'), { key: 'ArrowLeft', shiftKey: true });
    expect(latest.texts[0].start_ms).toBe(100);
    fireEvent.keyDown(edge('text-t1', 'end'), { key: 'End' });
    expect(latest.texts[0].end_ms).toBe(6000);
    fireEvent.keyDown(edge('text-t1', 'end'), { key: 'Home' });
    expect(latest.texts[0].end_ms).toBe(200);
    expect(fireEvent.keyDown(edge('text-t1', 'end'), { key: 'Enter' })).toBe(true);
  });

  it('trims a clip by its handle', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    drag(edge('clip-c1', 'end'), -60);
    expect(latest.clips[0].end_ms).toBe(3000);
  });

  it('gives a marker no length to change', () => {
    renderWithProviders(<Host first={fullTimeline()} />);
    expect(screen.queryByTestId('simulator-block-marker-0-start')).not.toBeInTheDocument();
    drag(block('marker-0'), 60);
    expect(latest.markers[0].at_ms).toBe(3000);
  });

  it('draws what is moved to an edge or the playhead near it, when asked to', () => {
    const stage = fakePlayer();
    stage.playTo(75);
    renderWithProviders(<Host first={fullTimeline()} stage={stage} snapping />);
    // 0:02.45 is within reach of the playhead at 0:02.5.
    drag(block('text-t1'), 87);
    expect(latest.texts[0].start_ms).toBe(2500);
    drag(edge('text-t1', 'end'), 33);
    expect(latest.texts[0].end_ms).toBe(4000);
  });
});

describe('the time scale', () => {
  it('follows the player and moves it', () => {
    const stage = fakePlayer();
    renderWithProviders(<Host first={timelineOf()} stage={stage} />);
    const ruler = screen.getByRole('slider', { name: 'Playhead' });
    stage.playTo(45);
    expect(ruler).toHaveAttribute('aria-valuenow', '1500');
    expect(ruler).toHaveAttribute('aria-valuetext', '0:01.5');
    fireEvent.pointerDown(ruler, { clientX: 120 });
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(60);
    fireEvent.pointerMove(ruler, { clientX: 180, buttons: 0 });
    expect(stage.spies.seekTo).toHaveBeenCalledTimes(1);
    fireEvent.pointerMove(ruler, { clientX: 180, buttons: 1 });
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(90);
    fireEvent.pointerMove(ruler, { clientX: 9999, buttons: 1 });
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(179);
  });

  it('moves by the arrow keys, Home and End', () => {
    const stage = fakePlayer();
    renderWithProviders(<Host first={timelineOf()} stage={stage} />);
    const ruler = screen.getByTestId('simulator-ruler');
    fireEvent.keyDown(ruler, { key: 'ArrowRight', shiftKey: true });
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(30);
    fireEvent.keyDown(ruler, { key: 'End' });
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(179);
    fireEvent.keyDown(ruler, { key: 'Home' });
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(0);
    expect(fireEvent.keyDown(ruler, { key: 'x' })).toBe(true);
  });
});

describe('the place in the video', () => {
  const { brand } = timelineOf();
  const withIntro = timelineOf({ brand: { ...brand, intro: { ...brand.intro, enabled: true } } });

  it('reads the intro and outro as the ends of the content', () => {
    expect(contentMsAt(withIntro, 30)).toBe(0);
    expect(contentMsAt(withIntro, 90)).toBe(1000);
    expect(contentMsAt(withIntro, 9999)).toBe(6000);
  });

  it('seeks past the intro, steps by frames and stays inside the video', () => {
    const stage = fakePlayer();
    const { result } = renderHook(() => useSeek(stage.player, withIntro));
    result.current.to(1000);
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(90);
    expect(result.current.now()).toBe(1000);
    result.current.step(-1);
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(89);
    result.current.step(-500);
    expect(stage.spies.seekTo).toHaveBeenLastCalledWith(0);
    result.current.toggle();
    expect(stage.spies.toggle).toHaveBeenCalled();
  });

  it('is the beginning while there is no player', () => {
    const { result } = renderHook(() => useSeek(null, withIntro));
    expect(result.current.now()).toBe(0);
    expect(() => {
      result.current.to(1000);
      result.current.step(1);
      result.current.toggle();
    }).not.toThrow();
  });

  it('follows playing and pausing, and stops listening when it is left', () => {
    const stage = fakePlayer();
    const { result, unmount } = renderHook(() => usePlayback(stage.player));
    expect(result.current).toEqual({ frame: 0, playing: false });
    stage.playTo(12);
    expect(result.current.frame).toBe(12);
    unmount();
    expect(stage.listening()).toBe(0);
    expect(renderHook(() => usePlayback(null)).result.current).toEqual({ frame: 0, playing: false });
  });
});

describe('the keys of the editor', () => {
  const act: Shortcuts = { toggle: vi.fn(), undo: vi.fn(), redo: vi.fn(), split: vi.fn(), remove: vi.fn(), step: vi.fn() };

  function Keys() {
    const [box, setBox] = useState<HTMLElement | null>(null);
    useShortcuts(box, act);
    return (
      <div ref={setBox} data-testid="box">
        <input aria-label="words" />
        <button type="button">press</button>
        <button type="button" data-own-arrows>block</button>
      </div>
    );
  }

  beforeEach(() => {
    Object.values(act).forEach((spy) => vi.mocked(spy).mockReset());
  });

  it.each([
    ['toggle', { key: ' ' }],
    ['undo', { key: 'z', ctrlKey: true }],
    ['redo', { key: 'y', ctrlKey: true }],
    ['redo', { key: 'Z', metaKey: true, shiftKey: true }],
    ['split', { key: 's' }],
    ['remove', { key: 'Delete' }],
    ['remove', { key: 'Backspace' }],
  ] as const)('do %s', (name, key) => {
    render(<Keys />);
    expect(fireEvent.keyDown(screen.getByTestId('box'), key)).toBe(false);
    expect(act[name]).toHaveBeenCalledTimes(1);
  });

  it('step by a frame, or ten with Shift', () => {
    render(<Keys />);
    fireEvent.keyDown(screen.getByTestId('box'), { key: 'ArrowRight' });
    fireEvent.keyDown(screen.getByTestId('box'), { key: 'ArrowLeft', shiftKey: true });
    expect(vi.mocked(act.step).mock.calls).toEqual([[1], [-10]]);
  });

  it('leave typing, buttons and blocks alone', () => {
    render(<Keys />);
    fireEvent.keyDown(screen.getByLabelText('words'), { key: 's' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'press' }), { key: ' ' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'block' }), { key: 'ArrowRight' });
    fireEvent.keyDown(screen.getByTestId('box'), { key: 's', altKey: true });
    fireEvent.keyDown(screen.getByTestId('box'), { key: 's', ctrlKey: true });
    fireEvent.keyDown(screen.getByTestId('box'), { key: 'q' });
    Object.values(act).forEach((spy) => expect(spy).not.toHaveBeenCalled());
  });

  it('stop when the editor is left', () => {
    const { unmount } = render(<Keys />);
    const box = screen.getByTestId('box');
    unmount();
    fireEvent.keyDown(box, { key: 's' });
    expect(act.split).not.toHaveBeenCalled();
  });
});
