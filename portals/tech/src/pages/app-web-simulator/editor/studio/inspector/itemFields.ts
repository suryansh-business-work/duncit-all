import type { Timeline, TimelineAudio, TimelineBlur, TimelineClip, TimelineCue, TimelineImage, TimelineText, TimelineZoom } from '../../../composition/timeline';
import { ANIMATION_KEY, FIT_KEY, FRAME_KEY, POSITION_KEY, STYLE_KEY, TRANSITION_KEY } from '../../labels';
import { MIN_ITEM_MS, SPEED, WHOLE_PICTURE, type Stretch } from '../edits';
import { hinted, numberField, percentField, secondsField, selectField, switchField, wordsField, type Field } from './fields';

/** The settings of each kind of thing on the timeline. */

type Marker = Timeline['markers'][number];

/** When a stretch begins and ends. */
const timeFields = <I extends Stretch>(lengthMs: number): Field<I>[] => [
  secondsField<I>('start', 'simulatorEditor.field.start', {
    minMs: 0,
    maxMs: lengthMs,
    read: (item) => item.start_ms,
    write: (start_ms) => ({ start_ms }) as Partial<I>,
  }),
  secondsField<I>('end', 'simulatorEditor.field.end', {
    minMs: MIN_ITEM_MS,
    maxMs: lengthMs,
    read: (item) => item.end_ms,
    write: (end_ms) => ({ end_ms }) as Partial<I>,
  }),
];

/** A clip's times are places in its own recording, not on the finished video. */
const clipTimeFields = (recordingMs: number): Field<TimelineClip>[] => {
  const [start, end] = timeFields<TimelineClip>(recordingMs);
  return [hinted(start, 'simulatorEditor.hint.clipStart'), hinted(end, 'simulatorEditor.hint.clipEnd')];
};

/** Where something is on the picture; a region leaves room for itself, so it stops short of the edge. */
const placeFields = <I extends { x: number; y: number }>(max: number): Field<I>[] => [
  percentField<I>('x', 'simulatorEditor.field.x', { max, read: (item) => item.x, write: (x) => ({ x }) as Partial<I> }),
  percentField<I>('y', 'simulatorEditor.field.y', { max, read: (item) => item.y, write: (y) => ({ y }) as Partial<I> }),
];

/** How large a region is, as a share of the picture. */
const sizeFields = <I extends { width: number; height: number }>(): Field<I>[] => [
  percentField<I>('width', 'simulatorEditor.field.width', { min: 2, read: (item) => item.width, write: (width) => ({ width }) as Partial<I> }),
  percentField<I>('height', 'simulatorEditor.field.height', { min: 2, read: (item) => item.height, write: (height) => ({ height }) as Partial<I> }),
];

const MAX_FADE_MS = 5000;

type CropSide = 'x' | 'y' | 'width' | 'height';

const cropOf = (clip: TimelineClip) => clip.crop ?? WHOLE_PICTURE;

const cropField = (side: CropSide, label: string, min: number, max: number): Field<TimelineClip> =>
  percentField<TimelineClip>(`crop_${side}`, label, {
    min,
    max,
    read: (clip) => cropOf(clip)[side],
    write: (value, clip) => ({ crop: { ...cropOf(clip), [side]: value } }),
  });

const CROP_FIELDS: readonly Field<TimelineClip>[] = [
  cropField('x', 'simulatorEditor.field.cropLeft', 0, 95),
  cropField('y', 'simulatorEditor.field.cropTop', 0, 95),
  cropField('width', 'simulatorEditor.field.cropWidth', 5, 100),
  cropField('height', 'simulatorEditor.field.cropHeight', 5, 100),
];

/** `recordingMs` is how long the clip's recording is; crop numbers show only while it is cropped. */
export const clipFields = (recordingMs: number, cropped: boolean): Field<TimelineClip>[] => [
  ...clipTimeFields(recordingMs),
  numberField<TimelineClip>('speed', 'simulatorEditor.field.speed', { range: { ...SPEED, step: 0.25 }, read: (clip) => clip.speed, write: (speed) => ({ speed }) }),
  hinted(percentField<TimelineClip>('volume', 'simulatorEditor.field.volume', { max: 200, read: (clip) => clip.volume, write: (volume) => ({ volume }) }), 'simulatorEditor.hint.volume'),
  selectField<TimelineClip>('fit', 'simulatorEditor.field.fit', FIT_KEY, { read: (clip) => clip.fit, write: (fit) => ({ fit: fit as TimelineClip['fit'] }) }),
  selectField<TimelineClip>('frame', 'simulatorEditor.field.frame', FRAME_KEY, { read: (clip) => clip.frame, write: (frame) => ({ frame: frame as TimelineClip['frame'] }) }),
  selectField<TimelineClip>('transition', 'simulatorEditor.field.transition', TRANSITION_KEY, {
    read: (clip) => clip.transition,
    write: (transition, clip) => ({ transition: transition as TimelineClip['transition'], transition_ms: clip.transition_ms || 400 }),
  }),
  secondsField<TimelineClip>('transition_length', 'simulatorEditor.field.transitionLength', {
    minMs: 0,
    maxMs: 2000,
    read: (clip) => clip.transition_ms,
    write: (transition_ms) => ({ transition_ms }),
  }),
  hinted(switchField<TimelineClip>('cropped', 'simulatorEditor.field.cropped', { read: (clip) => clip.crop !== null, write: (on) => ({ crop: on ? WHOLE_PICTURE : null }) }), 'simulatorEditor.hint.cropped'),
  ...(cropped ? CROP_FIELDS : []),
];

export const textFields = (lengthMs: number): Field<TimelineText>[] => [
  wordsField<TimelineText>('text', 'simulatorEditor.field.words', { max: 220, rows: 2, required: true, read: (item) => item.text, write: (text) => ({ text }) }),
  selectField<TimelineText>('style', 'simulatorEditor.field.style', STYLE_KEY, { read: (item) => item.style, write: (style) => ({ style: style as TimelineText['style'] }) }),
  selectField<TimelineText>('position', 'simulatorEditor.field.position', POSITION_KEY, {
    read: (item) => item.position,
    write: (position) => ({ position: position as TimelineText['position'] }),
  }),
  selectField<TimelineText>('animation', 'simulatorEditor.field.animation', ANIMATION_KEY, {
    read: (item) => item.animation,
    write: (animation) => ({ animation: animation as TimelineText['animation'] }),
  }),
  ...timeFields<TimelineText>(lengthMs),
];

export const zoomFields = (lengthMs: number): Field<TimelineZoom>[] => {
  const [x, y] = placeFields<TimelineZoom>(100);
  return [
    hinted(numberField<TimelineZoom>('scale', 'simulatorEditor.field.scale', { range: { min: 1, max: 4, step: 0.1 }, read: (item) => item.scale, write: (scale) => ({ scale }) }), 'simulatorEditor.hint.scale'),
    hinted(x, 'simulatorEditor.hint.zoomX'),
    hinted(y, 'simulatorEditor.hint.zoomY'),
    ...timeFields<TimelineZoom>(lengthMs),
  ];
};

export const blurFields = (lengthMs: number): Field<TimelineBlur>[] => [
  hinted(numberField<TimelineBlur>('strength', 'simulatorEditor.field.strength', { range: { min: 4, max: 60, step: 1 }, read: (item) => item.strength, write: (strength) => ({ strength }) }), 'simulatorEditor.hint.strength'),
  ...placeFields<TimelineBlur>(98),
  ...sizeFields<TimelineBlur>(),
  ...timeFields<TimelineBlur>(lengthMs),
];

export const imageFields = (lengthMs: number): Field<TimelineImage>[] => [
  ...placeFields<TimelineImage>(100),
  percentField<TimelineImage>('width', 'simulatorEditor.field.width', { min: 3, read: (item) => item.width, write: (width) => ({ width }) }),
  hinted(percentField<TimelineImage>('opacity', 'simulatorEditor.field.opacity', { read: (item) => item.opacity, write: (opacity) => ({ opacity }) }), 'simulatorEditor.hint.opacity'),
  ...timeFields<TimelineImage>(lengthMs),
];

const soundSeconds = (key: 'start_ms' | 'offset_ms' | 'duration_ms' | 'fade_in_ms' | 'fade_out_ms', label: string, minMs: number, maxMs: number): Field<TimelineAudio> =>
  secondsField<TimelineAudio>(key, label, { minMs, maxMs, read: (item) => item[key], write: (value) => ({ [key]: value }) });

/** `soundMs` is how long the sound itself is, 0 when that is not known. */
export const audioFields = (lengthMs: number, soundMs: number): Field<TimelineAudio>[] => [
  hinted(percentField<TimelineAudio>('volume', 'simulatorEditor.field.volume', { max: 200, read: (item) => item.volume, write: (volume) => ({ volume }) }), 'simulatorEditor.hint.volume'),
  soundSeconds('start_ms', 'simulatorEditor.field.start', 0, lengthMs),
  soundSeconds('duration_ms', 'simulatorEditor.field.length', MIN_ITEM_MS, lengthMs),
  soundSeconds('offset_ms', 'simulatorEditor.field.offset', 0, soundMs || lengthMs),
  soundSeconds('fade_in_ms', 'simulatorEditor.field.fadeIn', 0, MAX_FADE_MS),
  soundSeconds('fade_out_ms', 'simulatorEditor.field.fadeOut', 0, MAX_FADE_MS),
];

export const cueFields = (lengthMs: number): Field<TimelineCue>[] => [
  wordsField<TimelineCue>('text', 'simulatorEditor.field.words', { max: 300, rows: 2, required: true, read: (item) => item.text, write: (text) => ({ text }) }),
  ...timeFields<TimelineCue>(lengthMs),
];

export const markerFields = (lengthMs: number): Field<Marker>[] => [
  wordsField<Marker>('label', 'simulatorEditor.field.label', { max: 80, required: true, read: (item) => item.label, write: (label) => ({ label }) }),
  secondsField<Marker>('at', 'simulatorEditor.field.at', { minMs: 0, maxMs: lengthMs, read: (item) => item.at_ms, write: (at_ms) => ({ at_ms }) }),
];
