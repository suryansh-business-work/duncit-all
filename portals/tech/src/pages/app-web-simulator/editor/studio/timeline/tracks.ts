import type { Translate } from '@duncit/table';
import { placeClips, type Timeline } from '../../../composition/timeline';
import { preciseClock } from '../../../shared/format';
import type { ProjectMedia } from '../draft/project';
import type { Selection, Stretch } from '../edits';

/** The timeline as rows of blocks. */

export type TrackKey = 'recording' | 'text' | 'zoom' | 'blur' | 'image' | 'voice' | 'music' | 'caption' | 'marker';

/** A fill and the text colour that reads on it. */
export interface Tone {
  bg: string;
  fg: string;
}

export interface TrackBlock extends Stretch {
  selection: Selection;
  lane: number;
  /** What is printed on it. */
  text: string;
  /** What it is called aloud. */
  label: string;
}

export interface Track {
  key: TrackKey;
  title: string;
  tone: Tone;
  lanes: number;
  blocks: TrackBlock[];
}

const tone = (name: string): Tone => ({ bg: `${name}.main`, fg: `${name}.contrastText` });

const TONE: Readonly<Record<TrackKey, Tone>> = {
  recording: { bg: 'action.selected', fg: 'text.primary' },
  text: tone('info'),
  zoom: tone('secondary'),
  blur: tone('warning'),
  image: tone('success'),
  voice: tone('primary'),
  music: tone('secondary'),
  caption: tone('info'),
  marker: tone('error'),
};

const TITLE_KEY: Readonly<Record<TrackKey, string>> = {
  recording: 'simulatorEditor.track.recording',
  text: 'simulatorEditor.track.text',
  zoom: 'simulatorEditor.track.zoom',
  blur: 'simulatorEditor.track.blur',
  image: 'simulatorEditor.track.image',
  voice: 'simulatorEditor.track.voice',
  music: 'simulatorEditor.track.music',
  caption: 'simulatorEditor.track.caption',
  marker: 'simulatorEditor.track.marker',
};

type Row = Omit<TrackBlock, 'lane' | 'label'>;

/** Puts what overlaps on separate lanes, first come first served. */
function intoLanes(rows: readonly Row[]): { row: Row; lane: number }[] {
  const ends: number[] = [];
  return [...rows]
    .sort((a, b) => a.start_ms - b.start_ms)
    .map((row) => {
      const free = ends.findIndex((end) => end <= row.start_ms);
      const lane = free < 0 ? ends.length : free;
      ends[lane] = row.end_ms;
      return { row, lane };
    });
}

function trackOf(key: TrackKey, rows: readonly Row[], t: Translate): Track {
  const title = t(TITLE_KEY[key]);
  const placed = intoLanes(rows);
  return {
    key,
    title,
    tone: TONE[key],
    lanes: Math.max(1, ...placed.map(({ lane }) => lane + 1)),
    blocks: placed.map(({ row, lane }) => ({
      ...row,
      lane,
      label: t('simulatorEditor.timeline.block', { vars: { track: title, name: row.text, from: preciseClock(row.start_ms), to: preciseClock(row.end_ms) } }),
    })),
  };
}

export function tracksOf(timeline: Timeline, media: ProjectMedia, t: Translate): Track[] {
  const titles = new Map(media.recordings.map((entry) => [entry.id, entry.title]));
  const names = new Map(media.assets.map((entry) => [entry.id, entry.name]));
  const nameOf = (id: string): string => names.get(id) ?? t('simulatorEditor.timeline.missing');
  const span = ({ start_ms, end_ms }: Stretch): Stretch => ({ start_ms, end_ms });
  const clips = placeClips(timeline.clips).map(
    ({ clip, from_ms, length_ms }): Row => ({
      selection: { kind: 'clip', id: clip.id },
      start_ms: from_ms,
      end_ms: from_ms + length_ms,
      text: titles.get(clip.recording_id) ?? t('simulatorEditor.timeline.missing'),
    }),
  );
  const sounds = (kind: string): Row[] =>
    timeline.audio
      .filter((sound) => sound.kind === kind)
      .map((sound) => ({ selection: { kind: 'audio', id: sound.id }, start_ms: sound.start_ms, end_ms: sound.start_ms + sound.duration_ms, text: nameOf(sound.asset_id) }));
  const rows: Record<TrackKey, Row[]> = {
    recording: clips,
    text: timeline.texts.map((text) => ({ selection: { kind: 'text', id: text.id }, ...span(text), text: text.text })),
    zoom: timeline.zooms.map((zoom) => ({ selection: { kind: 'zoom', id: zoom.id }, ...span(zoom), text: t('simulatorEditor.timeline.zoomName', { vars: { scale: zoom.scale } }) })),
    blur: timeline.blurs.map((blur) => ({ selection: { kind: 'blur', id: blur.id }, ...span(blur), text: t('simulatorEditor.timeline.blurName') })),
    image: timeline.images.map((image) => ({ selection: { kind: 'image', id: image.id }, ...span(image), text: nameOf(image.asset_id) })),
    voice: sounds('VOICE'),
    music: sounds('MUSIC'),
    caption: timeline.captions.cues.map((cue, index) => ({ selection: { kind: 'caption', id: String(index) }, ...span(cue), text: cue.text })),
    marker: timeline.markers.map((marker, index) => ({ selection: { kind: 'marker', id: String(index) }, start_ms: marker.at_ms, end_ms: marker.at_ms, text: marker.label })),
  };
  return (Object.keys(TITLE_KEY) as TrackKey[]).map((key) => trackOf(key, rows[key], t));
}
