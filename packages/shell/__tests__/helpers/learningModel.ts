/**
 * A small typed stand-in for the player model (`LearningPlayerModel`) for the
 * settings pages: only the fields those pages read, with a spy for each thing
 * they call. The pages are tested without mounting the whole player.
 */
import { vi, type Mock } from 'vitest';
import type { CaptionChoice, TutorialLanguageCode } from '@duncit/utils';
import { DEFAULT_PREFS, type LearningPrefs } from '../../src/learning-player/learningPrefs';
import type { LearningVariant, SourceOption } from '../../src/learning-player/learningSource';
import { DEFAULT_PICTURE, type PictureSettings } from '../../src/learning-player/learningStyle';
import { NO_LOOP, type LoopPoints } from '../../src/learning-player/learningTime';
import type { SettingsView } from '../../src/learning-player/settings/settingsViews';
import type { AudioFxProblem } from '../../src/learning-player/useLearningAudioFx';
import type { LearningPlayerModel } from '../../src/learning-player/useLearningPlayer';
import type { SleepMode } from '../../src/learning-player/useLearningSleepTimer';

export const EN_VARIANT: LearningVariant = {
  id: 'l1',
  language: 'en',
  title: 'Set your venue timings',
  video_url: 'https://cdn.test/l1-en.mp4',
  thumbnail_url: 'https://cdn.test/l1.jpg',
  duration_sec: 120,
  chapters: [],
  renditions: [],
  sameTimeline: false,
};
export const HI_VARIANT: LearningVariant = { ...EN_VARIANT, id: 'l1-hi', language: 'hi', video_url: 'https://cdn.test/l1-hi.mp4' };

export const ORIGINAL_SOURCE: SourceOption = { label: '', height: 0, url: 'https://cdn.test/l1-en.mp4', size_bytes: 50 * 1024 * 1024, original: true };
export const P720_SOURCE: SourceOption = { label: '720p', height: 720, url: 'https://cdn.test/l1-720.mp4', size_bytes: 10 * 1024 * 1024, original: false };
export const P360_SOURCE: SourceOption = { label: '360p', height: 360, url: 'https://cdn.test/l1-360.mp4', size_bytes: 0, original: false };

/** The fields of the model the settings pages read. */
export interface FakeModel {
  prefs: LearningPrefs;
  update: Mock<(patch: Partial<LearningPrefs>) => void>;
  source: {
    variants: LearningVariant[];
    variant: LearningVariant;
    sources: SourceOption[];
    source: { option: SourceOption; auto: boolean };
    chooseQuality: Mock<(quality: string) => void>;
    chooseLanguage: Mock<(language: TutorialLanguageCode) => void>;
  };
  captions: { available: TutorialLanguageCode[]; choice: CaptionChoice };
  chooseCaptions: Mock<(choice: CaptionChoice) => void>;
  loop: { loop: LoopPoints; setPoint: Mock<(point: 'a' | 'b') => void>; clear: Mock<() => void> };
  sleep: { mode: SleepMode; remainingSec: number; choose: Mock<(mode: SleepMode) => void> };
  video: { position: number };
  audioFx: { problem: AudioFxProblem | null };
  display: { pipSupported: boolean };
  commands: { snapshot: Mock<() => void>; togglePip: Mock<() => void>; toggleHelp: Mock<() => void> };
  panels: { transcript: boolean; stats: boolean; help: boolean };
  togglePanel: Mock<(name: 'transcript' | 'stats' | 'help') => void>;
  settingsAnchor: HTMLElement | null;
  setSettingsAnchor: Mock<(anchor: HTMLElement | null) => void>;
  settingsView: SettingsView;
  setSettingsView: Mock<(view: SettingsView) => void>;
  picture: PictureSettings;
  setPicture: Mock<(picture: PictureSettings) => void>;
}

export interface ModelOverrides {
  prefs?: Partial<LearningPrefs>;
  source?: Partial<FakeModel['source']>;
  captions?: Partial<FakeModel['captions']>;
  loop?: Partial<FakeModel['loop']>;
  sleep?: Partial<FakeModel['sleep']>;
  video?: Partial<FakeModel['video']>;
  audioFx?: Partial<FakeModel['audioFx']>;
  display?: Partial<FakeModel['display']>;
  panels?: Partial<FakeModel['panels']>;
  menu?: Partial<Pick<FakeModel, 'settingsAnchor' | 'settingsView' | 'setSettingsAnchor' | 'setSettingsView' | 'picture' | 'setPicture'>>;
}

/** A model with every spy fresh. `model` is the typed fake (for spies), `m` is what a page takes. */
export function makeModel(over: ModelOverrides = {}) {
  const model: FakeModel = {
    prefs: { ...DEFAULT_PREFS, ...over.prefs },
    update: vi.fn(),
    source: {
      variants: [EN_VARIANT, HI_VARIANT],
      variant: EN_VARIANT,
      sources: [ORIGINAL_SOURCE, P720_SOURCE, P360_SOURCE],
      source: { option: P720_SOURCE, auto: true },
      chooseQuality: vi.fn(),
      chooseLanguage: vi.fn(),
      ...over.source,
    },
    captions: { available: ['en', 'hi'], choice: 'en', ...over.captions },
    chooseCaptions: vi.fn(),
    loop: { loop: NO_LOOP, setPoint: vi.fn(), clear: vi.fn(), ...over.loop },
    sleep: { mode: 'off', remainingSec: 0, choose: vi.fn(), ...over.sleep },
    video: { position: 83, ...over.video },
    audioFx: { problem: null, ...over.audioFx },
    display: { pipSupported: true, ...over.display },
    commands: { snapshot: vi.fn(), togglePip: vi.fn(), toggleHelp: vi.fn() },
    panels: { transcript: false, stats: false, help: false, ...over.panels },
    togglePanel: vi.fn(),
    settingsAnchor: null,
    setSettingsAnchor: vi.fn(),
    settingsView: 'main',
    setSettingsView: vi.fn(),
    picture: DEFAULT_PICTURE,
    setPicture: vi.fn(),
    ...over.menu,
  };
  // The one cast: a page reads a handful of fields of the real model, and this fake has exactly those.
  return { model, m: model as unknown as LearningPlayerModel };
}
