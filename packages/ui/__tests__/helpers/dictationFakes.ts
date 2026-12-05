/**
 * Browser fakes for dictation tests: a microphone stream, a MediaRecorder that
 * hands over what it was given, an AudioContext whose analyser reads `swing`,
 * and the Web Speech engine (SpeechRecognition) driven by the test.
 */
import { vi } from 'vitest';

export const track = { stop: vi.fn() };
export const stream = { getTracks: () => [track] };
export const getUserMedia = vi.fn();
export const closed = vi.fn();
export const meter = { swing: 0 };

export class FakeRecorder {
  static last: FakeRecorder | null = null;
  stream = stream;
  mimeType = '';
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor() {
    FakeRecorder.last = this;
  }
  start = vi.fn();
  stop = vi.fn(() => {
    this.onstop?.();
  });
  say(bytes: number) {
    this.ondataavailable?.({ data: new Blob([new Uint8Array(bytes)]) });
  }
}

export class FakeContext {
  createAnalyser = () => ({
    fftSize: 0,
    getByteTimeDomainData: (frame: Uint8Array) => frame.forEach((_value, index) => (frame[index] = index % 2 ? 128 + meter.swing : 128 - meter.swing)),
  });
  createMediaStreamSource = () => ({ connect: vi.fn() });
  close = () => {
    closed();
    return Promise.reject(new Error('closed already'));
  };
}

type Heard = readonly (readonly [words: string, final: boolean])[];

export class FakeEngine {
  static all: FakeEngine[] = [];
  /** How many more engines refuse to start. */
  static refusals = 0;
  /** The engine ends by itself when stopped (false: it never answers). */
  static endsOnStop = true;
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; [index: number]: { transcript: string } | undefined }> }) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  constructor() {
    FakeEngine.all.push(this);
  }
  start = vi.fn(() => {
    if (FakeEngine.refusals > 0) {
      FakeEngine.refusals -= 1;
      throw new Error('busy');
    }
  });
  stop = vi.fn(() => {
    if (FakeEngine.endsOnStop) this.onend?.();
  });
  abort = vi.fn();
  hear(heard: Heard) {
    this.onresult?.({ results: heard.map(([words, isFinal]) => Object.assign(words ? [{ transcript: words }] : [], { isFinal })) });
  }
  fail(error: string) {
    this.onerror?.({ error });
  }
  end() {
    this.onend?.();
  }
  static reset() {
    FakeEngine.all = [];
    FakeEngine.refusals = 0;
    FakeEngine.endsOnStop = true;
  }
  static get last(): FakeEngine {
    const engine = FakeEngine.all.at(-1);
    if (!engine) throw new Error('no engine started');
    return engine;
  }
}

/** Every browser fake in place, with nothing heard and nothing stored. */
export function stubBrowser() {
  meter.swing = 0;
  track.stop.mockReset();
  closed.mockReset();
  getUserMedia.mockReset().mockResolvedValue(stream);
  FakeEngine.reset();
  globalThis.localStorage.clear();
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal('AudioContext', FakeContext);
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
}
