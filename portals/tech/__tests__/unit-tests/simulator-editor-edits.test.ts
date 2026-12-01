import { describe, expect, it } from 'vitest';
import { clipLength, contentLength, type Timeline } from '../../src/pages/app-web-simulator/composition/timeline';
import * as edits from '../../src/pages/app-web-simulator/editor/studio/edits';
import { nextId } from '../../src/pages/app-web-simulator/editor/studio/edit/time';
import { blur, clip, fullTimeline, image, mediaLengths as media, sound, text, timelineOf, zoom } from '../mocks/simulator-editor.mock';

const {
  addAudio, addBlur, addClip, addCue, addImage, addMarker, addText, addZoom, brandOf, clipAt, mergeWithNext, moveClip, moveClipTo, moveItem, nextPart, nudgeItem,
  outputOf, patchClip, patchItem, rangeOf, removeClip, removeItem, resizeItem, setSpeed, sizeOf, spanOf, splitAt, stepClip, trimClip, withBrand, withOutput,
} = edits;

const spansOf = (rows: readonly { start_ms: number; end_ms: number }[]) => rows.map(({ start_ms, end_ms }) => [start_ms, end_ms]);
const order = (timeline: Timeline) => timeline.clips.map((entry) => entry.id);
const cues = (...rows: [number, number][]): Timeline['captions'] => ({ enabled: true, style: 'BOX', language: 'en', cues: rows.map(([start_ms, end_ms]) => ({ start_ms, end_ms, text: 'x' })) });

describe('cutting', () => {
  it('finds the clip at a moment, and the last one at the very end', () => {
    expect(clipAt(timelineOf(), 3999)?.clip.id).toBe('c1');
    expect(clipAt(timelineOf(), 4000)?.clip.id).toBe('c2');
    expect(clipAt(timelineOf(), 6000)?.clip.id).toBe('c2');
    expect(clipAt(timelineOf({ clips: [] }), 0)).toBeUndefined();
  });

  it('splits a clip where the playhead is, in the recording’s own time, and leaves the rest alone', () => {
    const timeline = timelineOf({ clips: [clip({ speed: 2, transition: 'FADE', transition_ms: 400 })], texts: [text()] });
    const next = splitAt(timeline, 500);
    expect(next.clips).toEqual([
      clip({ speed: 2, transition: 'FADE', transition_ms: 400, end_ms: 1000 }),
      clip({ id: 'c2', speed: 2, start_ms: 1000 }),
    ]);
    expect(contentLength(next)).toBe(contentLength(timeline));
    expect(order(splitAt(timelineOf(), 5000))).toEqual(['c1', 'c2', 'c3']);
    expect(next.texts).toEqual(timeline.texts);
  });

  it('does not split a sliver off either end, with no clip, or past what a video may hold', () => {
    const timeline = timelineOf();
    expect(splitAt(timeline, 50)).toBe(timeline);
    expect(splitAt(timeline, 3950)).toBe(timeline);
    const empty = timelineOf({ clips: [] });
    expect(splitAt(empty, 0)).toBe(empty);
    const full = timelineOf({ clips: Array.from({ length: 80 }, (_value, index) => clip({ id: `c${index}` })) });
    expect(splitAt(full, 2000)).toBe(full);
  });

  it('joins two parts that carry straight on, and refuses two that do not', () => {
    const split = splitAt(timelineOf({ clips: [clip()] }), 1500);
    expect(nextPart(split, 'c1')?.id).toBe('c2');
    expect(mergeWithNext(split, 'c1').clips).toEqual([clip()]);
    const apart = timelineOf({ clips: [clip(), clip({ id: 'c2', start_ms: 5000, end_ms: 6000 })] });
    expect(mergeWithNext(apart, 'c1')).toBe(apart);
    const faster = timelineOf({ clips: [clip(), clip({ id: 'c2', start_ms: 4000, end_ms: 6000, speed: 2 })] });
    expect(nextPart(faster, 'c1')).toBeNull();
    const other = timelineOf({ clips: [clip(), clip({ id: 'c2', recording_id: 'r2', start_ms: 4000, end_ms: 6000 })] });
    expect(nextPart(other, 'c1')).toBeNull();
    expect(nextPart(split, 'c2')).toBeNull();
    expect(nextPart(split, 'gone')).toBeNull();
    const three = timelineOf({ clips: [clip(), clip({ id: 'c2', start_ms: 4000, end_ms: 6000 }), clip({ id: 'c3', start_ms: 0, end_ms: 500 })] });
    expect(mergeWithNext(three, 'c1').clips.map((entry) => [entry.id, entry.end_ms])).toEqual([['c1', 6000], ['c3', 500]]);
  });

  it('takes a clip out with what was over it, and moves what follows up', () => {
    const timeline = timelineOf({
      texts: [text({ id: 'in', start_ms: 1000, end_ms: 2000 }), text({ id: 'across', start_ms: 3000, end_ms: 5000 }), text({ id: 'after', start_ms: 4500, end_ms: 5500 })],
      markers: [{ at_ms: 5000, label: 'm' }],
      audio: [sound({ start_ms: 4500, duration_ms: 1000 })],
      captions: cues([4000, 5000]),
    });
    const next = removeClip(timeline, 'c1');
    expect(order(next)).toEqual(['c2']);
    expect(next.texts.map((row) => [row.id, row.start_ms, row.end_ms])).toEqual([['across', 0, 1000], ['after', 500, 1500]]);
    expect(next.markers).toEqual([{ at_ms: 1000, label: 'm' }]);
    expect(next.audio.map((row) => [row.start_ms, row.duration_ms])).toEqual([[500, 1000]]);
    expect(spansOf(next.captions.cues)).toEqual([[0, 1000]]);
    expect(removeClip(timeline, 'gone')).toBe(timeline);
  });

  it('drops what has no content left to sit on', () => {
    const next = removeClip(timelineOf({ clips: [clip()], texts: [text()], audio: [sound()], markers: [{ at_ms: 3000, label: 'm' }] }), 'c1');
    expect(next).toMatchObject({ clips: [], texts: [], audio: [], markers: [{ at_ms: 0 }] });
  });

  it('shortens a clip from its end: what was over the cut goes, what follows moves up', () => {
    const timeline = timelineOf({ texts: [text({ id: 'cut', start_ms: 3200, end_ms: 3800 }), text({ id: 'after', start_ms: 4500, end_ms: 5500 })] });
    const next = trimClip(timeline, media, 'c1', 'end', 3000);
    expect(next.clips[0]).toMatchObject({ start_ms: 0, end_ms: 3000 });
    expect(next.texts.map((row) => [row.id, row.start_ms, row.end_ms])).toEqual([['after', 3500, 4500]]);
  });

  it('lengthens a clip from its end, no further than its recording, and moves what follows back', () => {
    const timeline = timelineOf({ texts: [text({ id: 'to-end', start_ms: 3000, end_ms: 4000 }), text({ id: 'after', start_ms: 4000, end_ms: 5000 })] });
    const next = trimClip(timeline, media, 'c1', 'end', 99_000);
    expect(next.clips[0].end_ms).toBe(8000);
    expect(next.texts.map((row) => [row.id, row.start_ms, row.end_ms])).toEqual([['to-end', 3000, 4000], ['after', 8000, 9000]]);
    expect(trimClip(timelineOf(), { recordings: new Map(), assets: new Map() }, 'c1', 'end', 99_000).clips[0].end_ms).toBe(4000);
  });

  it('moves the start of a clip both ways', () => {
    const timeline = timelineOf({ clips: [clip({ start_ms: 1000 })], texts: [text({ start_ms: 1500, end_ms: 2500 })] });
    const later = trimClip(timeline, media, 'c1', 'start', 2000);
    expect(later.clips[0].start_ms).toBe(2000);
    expect(spansOf(later.texts)).toEqual([[500, 1500]]);
    const earlier = trimClip(timeline, media, 'c1', 'start', -500);
    expect(earlier.clips[0].start_ms).toBe(0);
    expect(spansOf(earlier.texts)).toEqual([[2500, 3500]]);
  });

  it('never trims a clip away, and does nothing when nothing moves', () => {
    const timeline = timelineOf();
    expect(clipLength(trimClip(timeline, media, 'c1', 'start', 9999).clips[0])).toBe(100);
    expect(clipLength(trimClip(timeline, media, 'c1', 'end', 0).clips[0])).toBe(100);
    expect(trimClip(timeline, media, 'c1', 'end', 4000)).toBe(timeline);
    expect(trimClip(timeline, media, 'gone', 'end', 1)).toBe(timeline);
  });

  it('keeps what is over a clip at its share of the way through when the speed changes', () => {
    const timeline = timelineOf({ texts: [text({ start_ms: 1000, end_ms: 2000 }), text({ id: 'after', start_ms: 4500, end_ms: 5000 })] });
    const next = setSpeed(timeline, 'c1', 2);
    expect(contentLength(next)).toBe(4000);
    expect(spansOf(next.texts)).toEqual([[500, 1000], [2500, 3000]]);
    expect(spansOf(setSpeed(timeline, 'c2', 2).texts)).toEqual([[1000, 2000], [4250, 4500]]);
    expect(setSpeed(timeline, 'c1', 99).clips[0].speed).toBe(4);
    expect(setSpeed(timeline, 'c1', 0).clips[0].speed).toBe(0.25);
    expect(setSpeed(timeline, 'gone', 2)).toBe(timeline);
  });
});

describe('arranging', () => {
  it('moves a clip with what is drawn over it, and leaves the voice and captions where they are', () => {
    const timeline = { ...fullTimeline(), texts: [text(), text({ id: 't2', start_ms: 4500, end_ms: 5500 })], markers: [{ at_ms: 2000, label: 'a' }, { at_ms: 4500, label: 'b' }, { at_ms: 6000, label: 'end' }] };
    const next = moveClip(timeline, 'c1', 1);
    expect(order(next)).toEqual(['c2', 'c1']);
    expect(spansOf(next.texts)).toEqual([[3000, 4000], [500, 1500]]);
    expect(spansOf(next.zooms)).toEqual([[3000, 5000]]);
    expect(next.markers.map((row) => row.label)).toEqual(['b', 'a', 'end']);
    expect(next.audio).toEqual(timeline.audio);
    expect(next.captions).toEqual(timeline.captions);
  });

  it('keeps the order inside its bounds and ignores a move to the same place', () => {
    const timeline = timelineOf();
    expect(order(moveClip(timeline, 'c1', 99))).toEqual(['c2', 'c1']);
    expect(moveClip(timeline, 'c1', -5)).toBe(timeline);
    expect(moveClip(timeline, 'gone', 1)).toBe(timeline);
    expect(order(stepClip(timeline, 'c2', -1))).toEqual(['c2', 'c1']);
    expect(stepClip(timeline, 'c2', 1)).toBe(timeline);
  });

  it('puts a clip where its middle was dropped', () => {
    const timeline = timelineOf();
    expect(order(moveClipTo(timeline, 'c1', 4000))).toEqual(['c2', 'c1']);
    expect(moveClipTo(timeline, 'c1', 200)).toBe(timeline);
    expect(moveClipTo(timeline, 'gone', 200)).toBe(timeline);
  });

  it('adds a whole recording after the selected clip, or at the end', () => {
    const timeline = timelineOf({ texts: [text({ start_ms: 4500, end_ms: 5500 })] });
    const between = addClip(timeline, { id: 'r2', duration_ms: 3000 }, 'c1');
    expect(order(between?.timeline as Timeline)).toEqual(['c1', 'c3', 'c2']);
    expect(between?.timeline.clips[1]).toEqual(clip({ id: 'c3', recording_id: 'r2', end_ms: 3000 }));
    expect(spansOf(between?.timeline.texts ?? [])).toEqual([[7500, 8500]]);
    expect(order(addClip(timeline, { id: 'r2', duration_ms: 3000 }, null)?.timeline as Timeline)).toEqual(['c1', 'c2', 'c3']);
    expect(addClip(timeline, { id: 'r2', duration_ms: 50 }, null)).toBeNull();
    expect(addClip(timelineOf({ clips: Array.from({ length: 80 }, () => clip()) }), { id: 'r2', duration_ms: 3000 }, null)).toBeNull();
  });

  it('changes a clip’s settings together: the part, the speed, the look and the crop', () => {
    const next = patchClip(timelineOf(), media, 'c1', { start_ms: 500, end_ms: 4500, speed: 2, volume: 0.4, frame: 'PHONE', crop: { x: 0.5, y: 0.25, width: 1, height: 0.5 } });
    expect(next.clips[0]).toMatchObject({ start_ms: 500, end_ms: 4500, speed: 2, volume: 0.4, frame: 'PHONE', crop: { x: 0.5, y: 0.25, width: 0.5, height: 0.5 } });
    expect(patchClip(next, media, 'c1', { fit: 'COVER' }).clips[0]).toMatchObject({ fit: 'COVER', crop: { width: 0.5 } });
    expect(patchClip(next, media, 'c1', { crop: null }).clips[0].crop).toBeNull();
    expect(patchClip(next, media, 'gone', { volume: 0 })).toBe(next);
  });

  it('gives a new row an id no other has', () => {
    expect(nextId([], 't')).toBe('t1');
    expect(nextId([{ id: 't2' }], 't')).toBe('t3');
  });
});

describe('where things are', () => {
  it.each([
    ['clip', 'c2', [4000, 6000]],
    ['audio', 'a1', [500, 3500]],
    ['marker', '0', [2000, 2000]],
    ['caption', '0', [0, 1000]],
    ['text', 't1', [1000, 2000]],
  ] as const)('finds a %s', (kind, id, [start_ms, end_ms]) => {
    expect(spanOf(fullTimeline(), { kind, id })).toEqual({ start_ms, end_ms });
  });

  it.each(['clip', 'audio', 'marker', 'caption', 'text'] as const)('knows when a %s is gone', (kind) => {
    const gone = { kind, id: '99' };
    const timeline = fullTimeline();
    expect(spanOf(timeline, gone)).toBeNull();
    expect(rangeOf(timeline, media, gone, 'start')).toEqual({ min: 0, max: 0 });
    expect(moveItem(timeline, media, gone, 100)).toBe(timeline);
    expect(nudgeItem(timeline, media, gone, 100)).toBe(timeline);
    expect(resizeItem(timeline, media, gone, 'end', 100)).toEqual(timeline);
  });

  it('says how far each end of a thing can be pulled', () => {
    const timeline = { ...fullTimeline(), clips: [clip({ start_ms: 1000, speed: 2 }), clip({ id: 'c2', start_ms: 4000, end_ms: 6000 })] };
    expect(rangeOf(timeline, media, { kind: 'clip', id: 'c1' }, 'start')).toEqual({ min: -500, max: 1450 });
    expect(rangeOf(timeline, media, { kind: 'clip', id: 'c1' }, 'end')).toEqual({ min: 50, max: 3500 });
    expect(rangeOf(timeline, { recordings: new Map(), assets: new Map() }, { kind: 'clip', id: 'c1' }, 'end').max).toBe(1500);
    expect(rangeOf(fullTimeline(), media, { kind: 'text', id: 't1' }, 'start')).toEqual({ min: 0, max: 1900 });
    expect(rangeOf(fullTimeline(), media, { kind: 'text', id: 't1' }, 'end')).toEqual({ min: 1100, max: 6000 });
  });

  it('keeps a sound within itself and the content', () => {
    const timeline = timelineOf({ audio: [sound({ start_ms: 1000, offset_ms: 400 }), sound({ id: 'a2', asset_id: 'song' })] });
    expect(rangeOf(timeline, media, { kind: 'audio', id: 'a1' }, 'start')).toEqual({ min: 600, max: 3900 });
    expect(rangeOf(timeline, media, { kind: 'audio', id: 'a1' }, 'end')).toEqual({ min: 1100, max: 5600 });
    expect(rangeOf(timeline, media, { kind: 'audio', id: 'a2' }, 'end').max).toBe(6000);
  });

  it('keeps a caption between its neighbours', () => {
    const timeline = timelineOf({ captions: cues([0, 1000], [1500, 2500], [3000, 4000]) });
    expect(rangeOf(timeline, media, { kind: 'caption', id: '1' }, 'start')).toEqual({ min: 1000, max: 2400 });
    expect(rangeOf(timeline, media, { kind: 'caption', id: '1' }, 'end')).toEqual({ min: 1600, max: 3000 });
    expect(rangeOf(timeline, media, { kind: 'caption', id: '2' }, 'end').max).toBe(6000);
  });
});

describe('moving and resizing', () => {
  it('moves an overlay at the same length, inside the content', () => {
    expect(spansOf(moveItem(fullTimeline(), media, { kind: 'text', id: 't1' }, 2500.4).texts)).toEqual([[2500, 3500]]);
    expect(spansOf(moveItem(fullTimeline(), media, { kind: 'zoom', id: 'z1' }, 9000).zooms)).toEqual([[4000, 6000]]);
    expect(spansOf(nudgeItem(fullTimeline(), media, { kind: 'image', id: 'i1' }, -500).images)).toEqual([[0, 2000]]);
  });

  it('moves a caption and a marker only between their neighbours', () => {
    const timeline = timelineOf({ captions: cues([0, 1000], [1500, 2000], [3000, 4000]), markers: [{ at_ms: 1000, label: 'a' }, { at_ms: 2000, label: 'b' }, { at_ms: 3000, label: 'c' }] });
    expect(spansOf(moveItem(timeline, media, { kind: 'caption', id: '1' }, 9000).captions.cues)).toEqual([[0, 1000], [2500, 3000], [3000, 4000]]);
    expect(spansOf(moveItem(timeline, media, { kind: 'caption', id: '0' }, 400).captions.cues)[0]).toEqual([400, 1400]);
    expect(spansOf(moveItem(timeline, media, { kind: 'caption', id: '2' }, 9000).captions.cues)[2]).toEqual([5000, 6000]);
    expect(moveItem(timeline, media, { kind: 'marker', id: '1' }, 9000).markers[1].at_ms).toBe(3000);
    expect(moveItem(timeline, media, { kind: 'marker', id: '0' }, -1).markers[0].at_ms).toBe(0);
    expect(nudgeItem(timeline, media, { kind: 'marker', id: '2' }, 9000).markers[2].at_ms).toBe(6000);
  });

  it('moves a sound without cutting it, and a clip by its place in the order', () => {
    expect(moveItem(fullTimeline(), media, { kind: 'audio', id: 'a1' }, 5900).audio[0]).toMatchObject({ start_ms: 3000, duration_ms: 3000 });
    expect(order(moveItem(fullTimeline(), media, { kind: 'clip', id: 'c1' }, 4000))).toEqual(['c2', 'c1']);
    expect(order(nudgeItem(fullTimeline(), media, { kind: 'clip', id: 'c1' }, 1000))).toEqual(['c2', 'c1']);
  });

  it('pulls the ends of an overlay', () => {
    const at = { kind: 'blur', id: 'b1' } as const;
    expect(spansOf(resizeItem(fullTimeline(), media, at, 'start', 200).blurs)).toEqual([[200, 2000]]);
    expect(spansOf(resizeItem(fullTimeline(), media, at, 'end', 99_999).blurs)).toEqual([[1000, 6000]]);
    expect(spansOf(resizeItem(fullTimeline(), media, at, 'start', 99_999).blurs)).toEqual([[1900, 2000]]);
  });

  it('pulls the ends of a clip in the recording’s own time', () => {
    const timeline = timelineOf({ clips: [clip({ start_ms: 1000, speed: 2 })] });
    expect(resizeItem(timeline, media, { kind: 'clip', id: 'c1' }, 'end', 2500).clips[0].end_ms).toBe(6000);
    expect(resizeItem(timeline, media, { kind: 'clip', id: 'c1' }, 'start', 500).clips[0].start_ms).toBe(2000);
  });

  it('pulls the start of a sound into the sound, so what is heard later stays in place', () => {
    const at = { kind: 'audio', id: 'a1' } as const;
    expect(resizeItem(fullTimeline(), media, at, 'start', 900).audio[0]).toMatchObject({ start_ms: 900, offset_ms: 400, duration_ms: 2600 });
    expect(resizeItem(fullTimeline(), media, at, 'end', 2000).audio[0]).toMatchObject({ start_ms: 500, offset_ms: 0, duration_ms: 1500 });
  });
});

describe('settings of one thing', () => {
  it('keeps a stretch at least a moment long and inside the content', () => {
    expect(spansOf(patchItem(fullTimeline(), media, { kind: 'text', id: 't1' }, { start_ms: 3000 }).texts)).toEqual([[3000, 3100]]);
    expect(spansOf(patchItem(fullTimeline(), media, { kind: 'text', id: 't1' }, { end_ms: 9000 }).texts)).toEqual([[1000, 6000]]);
    expect(patchItem(fullTimeline(), media, { kind: 'text', id: 'gone' }, { text: 'x' }).texts).toEqual([text()]);
  });

  it('keeps a hidden region on the picture', () => {
    expect(patchItem(fullTimeline(), media, { kind: 'blur', id: 'b1' }, { x: 0.75 }).blurs[0]).toMatchObject({ x: 0.75, width: 0.25 });
  });

  it('keeps a sound inside what it has', () => {
    expect(patchItem(fullTimeline(), media, { kind: 'audio', id: 'a1' }, { offset_ms: 4000 }).audio[0]).toMatchObject({ offset_ms: 4000, duration_ms: 1000 });
    expect(patchItem(fullTimeline(), media, { kind: 'audio', id: 'a1' }, { offset_ms: 9000 }).audio[0]).toMatchObject({ offset_ms: 4900, duration_ms: 100 });
    expect(patchItem(fullTimeline(), media, { kind: 'audio', id: 'a2' }, { offset_ms: 9000 }).audio[1]).toMatchObject({ offset_ms: 9000, duration_ms: 6000 });
    expect(patchItem(timelineOf({ audio: [sound({ asset_id: 'gone' })] }), media, { kind: 'audio', id: 'a1' }, { offset_ms: 7 }).audio[0].offset_ms).toBe(7);
  });

  it('changes a clip, a caption and a marker', () => {
    expect(patchItem(fullTimeline(), media, { kind: 'clip', id: 'c1' }, { volume: 0 }).clips[0].volume).toBe(0);
    const two = { ...fullTimeline(), captions: cues([0, 1000], [1000, 2000]), markers: [{ at_ms: 0, label: 'a' }, { at_ms: 2000, label: 'b' }] };
    expect(patchItem(two, media, { kind: 'caption', id: '1' }, { text: 'New' }).captions.cues.map((cue) => cue.text)).toEqual(['x', 'New']);
    expect(patchItem(two, media, { kind: 'marker', id: '1' }, { label: 'New' }).markers.map((marker) => marker.label)).toEqual(['a', 'New']);
  });

  it.each([
    ['clip', 'c2', (timeline: Timeline) => timeline.clips.length, 1],
    ['audio', 'a1', (timeline: Timeline) => timeline.audio.length, 1],
    ['caption', '0', (timeline: Timeline) => timeline.captions.cues.length, 0],
    ['marker', '0', (timeline: Timeline) => timeline.markers.length, 0],
    ['zoom', 'z1', (timeline: Timeline) => timeline.zooms.length, 0],
  ] as const)('takes out a %s', (kind, id, count, left) => {
    expect(count(removeItem(fullTimeline(), { kind, id }))).toBe(left);
  });
});

describe('adding', () => {
  it('adds overlays at the playhead, inside the content, and selects them', () => {
    const timeline = timelineOf();
    expect(addText(timeline, 1000, 'Hi')).toMatchObject({ selection: { kind: 'text', id: 't1' }, timeline: { texts: [{ id: 't1', start_ms: 1000, end_ms: 3500, text: 'Hi' }] } });
    expect(addZoom(timeline, 5950)?.timeline.zooms).toEqual([zoom({ start_ms: 5900, end_ms: 6000, x: 0.5, y: 0.5, scale: 1.4 })]);
    expect(addBlur(timeline, 0)?.timeline.blurs[0]).toMatchObject({ id: 'b1', strength: 20 });
    expect(addImage(timeline, 0, 'logo')?.timeline.images[0]).toMatchObject({ id: 'i1', asset_id: 'logo', opacity: 1 });
  });

  it('adds nothing where there is no content, or no room for one more', () => {
    const empty = timelineOf({ clips: [] });
    expect(addText(empty, 0, 'Hi')).toBeNull();
    expect(addAudio(empty, media, 0, { id: 'voice', kind: 'VOICE' })).toBeNull();
    expect(addCue(empty, 0, 'Hi')).toBeNull();
    expect(addImage(timelineOf({ images: Array.from({ length: 20 }, () => image()) }), 0, 'logo')).toBeNull();
    expect(addAudio(timelineOf({ audio: Array.from({ length: 60 }, () => sound()) }), media, 0, { id: 'voice', kind: 'VOICE' })).toBeNull();
    expect(addMarker(timelineOf({ markers: Array.from({ length: 60 }, () => ({ at_ms: 0, label: 'm' })) }), 0, 'Hi')).toBeNull();
    expect(addCue(timelineOf({ captions: cues(...Array.from({ length: 400 }, (_value, index): [number, number] => [index * 10, index * 10 + 10])) }), 4100, 'Hi')).toBeNull();
  });

  it('adds a voice whole and at full volume, and music quietly with a fade', () => {
    expect(addAudio(timelineOf(), media, 500, { id: 'voice', kind: 'VOICE' })?.timeline.audio).toEqual([sound({ duration_ms: 5000 })]);
    expect(addAudio(timelineOf(), media, 0, { id: 'song', kind: 'MUSIC' })?.timeline.audio[0]).toMatchObject({ kind: 'MUSIC', duration_ms: 6000, volume: 0.3, fade_in_ms: 800, fade_out_ms: 800 });
  });

  it('puts a caption in the room at the playhead, in time order', () => {
    const timeline = timelineOf({ captions: cues([0, 1000], [3000, 4000]) });
    const between = addCue(timeline, 500, 'Hi');
    expect(between?.selection).toEqual({ kind: 'caption', id: '1' });
    expect(spansOf(between?.timeline.captions.cues ?? [])).toEqual([[0, 1000], [1000, 3000], [3000, 4000]]);
    expect(spansOf(addCue(timeline, 5000, 'Hi')?.timeline.captions.cues ?? []).at(-1)).toEqual([5000, 6000]);
    expect(spansOf(addCue(timelineOf({ captions: cues([1000, 2000]) }), 0, 'Hi')?.timeline.captions.cues ?? [])[0]).toEqual([0, 1000]);
    expect(addCue(timeline, 2950, 'Hi')).toBeNull();
  });

  it('puts a marker among the others in time order', () => {
    const timeline = timelineOf({ markers: [{ at_ms: 1000, label: 'a' }, { at_ms: 3000, label: 'c' }] });
    expect(addMarker(timeline, 2000, 'b')).toMatchObject({ selection: { id: '1' }, timeline: { markers: [{ label: 'a' }, { label: 'b' }, { label: 'c' }] } });
    expect(addMarker(timeline, 99_000, 'end')?.timeline.markers.at(-1)).toEqual({ at_ms: 6000, label: 'end' });
  });
});

describe('the video’s own settings', () => {
  it('reads and writes the brand, captions and presses together', () => {
    const next = withBrand(timelineOf(), { color: '#00AA55', intro: true, intro_ms: 3000, touches: true, captions: false, captions_style: 'PLAIN' });
    expect(next.brand).toMatchObject({ color: '#00AA55', intro: { enabled: true, title: 'Duncit', duration_ms: 3000 }, outro: { enabled: false, title: 'Thanks' } });
    expect(next.touches).toEqual({ enabled: true, color: '#F82C2E' });
    expect(next.captions).toMatchObject({ enabled: false, style: 'PLAIN', language: 'en' });
    expect(withBrand(timelineOf(), brandOf(timelineOf()))).toEqual(timelineOf());
  });

  it('sizes a preset in a shape as the server does', () => {
    expect(sizeOf('1080P', '9:16')).toEqual({ width: 1080, height: 1920 });
    expect(sizeOf('720P', '16:9')).toEqual({ width: 1280, height: 720 });
    expect(sizeOf('1440P', '1:1')).toEqual({ width: 1440, height: 1440 });
    expect(sizeOf('2160P', '9:16')).toEqual({ width: 2160, height: 3840 });
    expect(sizeOf('1080P', 'CUSTOM')).toBeNull();
    expect(sizeOf('CUSTOM', '1:1')).toBeNull();
  });

  it('names a size when a preset and a shape fit it', () => {
    expect(outputOf(timelineOf())).toEqual({ preset: '1080P', aspect: '9:16', width: 1080, height: 1920, fps: '30', background: '#101014' });
    expect(outputOf(timelineOf({ width: 500, height: 900 }))).toMatchObject({ preset: 'CUSTOM', aspect: 'CUSTOM' });
  });

  it('changes the size by preset, by shape and by hand', () => {
    expect(withOutput(timelineOf(), { aspect: '1:1' })).toMatchObject({ width: 1080, height: 1080 });
    expect(withOutput(timelineOf(), { preset: '720P' })).toMatchObject({ width: 720, height: 1280 });
    expect(withOutput(timelineOf({ width: 500, height: 900 }), { aspect: '4:5' })).toMatchObject({ width: 1080, height: 1350 });
    expect(withOutput(timelineOf(), { aspect: 'CUSTOM' })).toMatchObject({ width: 1080, height: 1920 });
    expect(withOutput(timelineOf(), { width: 1001 })).toMatchObject({ width: 1002, height: 1920 });
    expect(withOutput(timelineOf(), { fps: '60', background: '#FFFFFF' })).toMatchObject({ fps: 60, background: '#FFFFFF', width: 1080 });
  });
});

describe('a blur kept on the picture', () => {
  it('leaves a region that already fits alone', () => {
    expect(edits.insidePicture(blur())).toEqual(blur());
  });
});
