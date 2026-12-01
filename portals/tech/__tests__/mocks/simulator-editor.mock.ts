import type { Timeline, TimelineAudio, TimelineBlur, TimelineClip, TimelineImage, TimelineText, TimelineZoom } from '../../src/pages/app-web-simulator/composition/timeline';
import type { VideoProject } from '../../src/pages/app-web-simulator/editor/queries';

/** A small video: two parts of one recording, 4 s and 2 s, with nothing over them unless a test says so. */

export const clip = (over: Partial<TimelineClip> = {}): TimelineClip => ({
  id: 'c1',
  recording_id: 'r1',
  start_ms: 0,
  end_ms: 4000,
  speed: 1,
  volume: 1,
  fit: 'CONTAIN',
  frame: 'NONE',
  transition: 'NONE',
  transition_ms: 0,
  crop: null,
  ...over,
});

export const text = (over: Partial<TimelineText> = {}): TimelineText => ({ id: 't1', start_ms: 1000, end_ms: 2000, text: 'Open the app', position: 'BOTTOM', style: 'SUBTITLE', animation: 'NONE', ...over });
export const zoom = (over: Partial<TimelineZoom> = {}): TimelineZoom => ({ id: 'z1', start_ms: 1000, end_ms: 3000, x: 0.5, y: 0.25, scale: 2, ...over });
export const blur = (over: Partial<TimelineBlur> = {}): TimelineBlur => ({ id: 'b1', start_ms: 1000, end_ms: 2000, x: 0.1, y: 0.2, width: 0.5, height: 0.1, strength: 20, ...over });
export const image = (over: Partial<TimelineImage> = {}): TimelineImage => ({ id: 'i1', start_ms: 0, end_ms: 2000, asset_id: 'logo', x: 0.1, y: 0.2, width: 0.25, opacity: 0.5, ...over });
export const sound = (over: Partial<TimelineAudio> = {}): TimelineAudio => ({
  id: 'a1',
  asset_id: 'voice',
  kind: 'VOICE',
  start_ms: 500,
  offset_ms: 0,
  duration_ms: 3000,
  volume: 1,
  fade_in_ms: 0,
  fade_out_ms: 0,
  ...over,
});

export const timelineOf = (over: Partial<Timeline> = {}): Timeline => ({
  width: 1080,
  height: 1920,
  fps: 30,
  background: '#101014',
  clips: [clip(), clip({ id: 'c2', start_ms: 4000, end_ms: 6000 })],
  texts: [],
  zooms: [],
  blurs: [],
  images: [],
  audio: [],
  captions: { enabled: true, style: 'BOX', language: 'en', cues: [] },
  touches: { enabled: false, color: '#F82C2E' },
  brand: {
    color: '#F82C2E',
    watermark: false,
    intro: { enabled: false, title: 'Duncit', subtitle: '', duration_ms: 2000 },
    outro: { enabled: false, title: 'Thanks', subtitle: '', duration_ms: 2000 },
  },
  markers: [],
  ...over,
});

/** A video with one of everything on it. */
export const fullTimeline = (): Timeline =>
  timelineOf({
    texts: [text()],
    zooms: [zoom()],
    blurs: [blur()],
    images: [image()],
    audio: [sound(), sound({ id: 'a2', asset_id: 'song', kind: 'MUSIC', start_ms: 0, duration_ms: 6000, volume: 0.3 })],
    captions: { enabled: true, style: 'BOX', language: 'en', cues: [{ start_ms: 0, end_ms: 1000, text: 'Hello there' }] },
    markers: [{ at_ms: 2000, label: 'Sign in' }],
  });

/** A recording of 8 s, a voice of 5 s, a song of unknown length and a picture. */
export const projectOf = (timeline: Timeline = timelineOf(), over: Partial<VideoProject> = {}): VideoProject => ({
  id: 'p1',
  name: 'Sign in tutorial',
  revision: 3,
  timeline_json: JSON.stringify(timeline),
  recordings: [
    {
      id: 'r1',
      title: 'Sign in on mWeb',
      duration_ms: 8000,
      width: 390,
      height: 844,
      url: 'https://server.duncit.com/simulator/media/r1',
      interactions: [{ at_ms: 1000, type: 'CLICK', x: 0.5, y: 0.5 }],
    },
  ],
  assets: [
    { id: 'voice', kind: 'VOICE', name: 'line-1.mp3', duration_ms: 5000, url: 'https://server.duncit.com/simulator/media/voice' },
    { id: 'song', kind: 'MUSIC', name: 'song.mp3', duration_ms: 0, url: 'https://server.duncit.com/simulator/media/song' },
    { id: 'logo', kind: 'IMAGE', name: 'logo.png', duration_ms: 0, url: 'https://server.duncit.com/simulator/media/logo' },
  ],
  ...over,
});

export const mediaLengths = {
  recordings: new Map([['r1', 8000]]),
  assets: new Map([
    ['voice', 5000],
    ['song', 0],
    ['logo', 0],
  ]),
};
