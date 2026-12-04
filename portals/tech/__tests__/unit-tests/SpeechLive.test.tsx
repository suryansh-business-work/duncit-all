/**
 * Tech › Speech Intelligence › Live Test. What has to hold: the microphone is
 * asked for only when pressed and always let go; one model at a time reads the
 * whole recording, once; a busy one waits its turn while somebody speaks and
 * stops once they stopped; a failed one says why and can go on from where it stopped.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../testkit';
import { ops, resetOps } from '../mocks/ops';

vi.mock('@apollo/client/react', async (io) => (await import('../mocks/ops')).apolloOpsFactory(io as never));
vi.mock('@duncit/dialogs', async (io) => (await import('../mocks/ops')).dialogsOpsFactory(io as never));
vi.mock('../../src/lib/session', async (io) => ({ ...(await io<typeof import('../../src/lib/session')>()), getToken: () => 'token-1' }));

import { loudness, Recording, SAMPLE_RATE, toPcm16k } from '../../src/pages/speech/live/live.audio';
import { nextStretch, settle } from '../../src/pages/speech/live/live.phrases';
import LivePage from '../../src/pages/speech/live';

const RATE = 48_000;
const model = (name: string, over = {}) => ({ name, installed: true, downloading: false, disk_mb: 480, download_mb: 486, ram_mb: 1100, gpu_mb: 1300, can_translate: true, active: false, loaded: false, error: '', ...over });
const line = (start_ms: number, end_ms: number, text: string, confidence = 0.8) => ({ start_ms, end_ms, text, confidence });
const s = (seconds: number) => seconds * SAMPLE_RATE;

describe('the sound', () => {
  it('becomes 16 kHz whatever the microphone gives, and never overflows', () => {
    expect(toPcm16k(new Float32Array(4800).fill(0.5), 48_000)).toHaveLength(1600);
    expect(toPcm16k(new Float32Array(4410).fill(0.5), 44_100)).toHaveLength(1600);
    expect(toPcm16k(new Float32Array(800).fill(0.5), 8000)).toHaveLength(1600);
    expect([...toPcm16k(Float32Array.of(0, 0.3, 0.6, -2, -2, -2), 48_000)]).toEqual([Math.round(0.3 * 32_767), -32_767]);
    expect([...toPcm16k(Float32Array.of(0.25, 1), 8000)]).toEqual([8192, 8192, 32_767, 32_767]);
  });

  it('has a loudness from 0 to 100', () => {
    expect([loudness(new Float32Array(0)), loudness(new Float32Array(10)), loudness(new Float32Array(10).fill(0.1)), loudness(new Float32Array(10).fill(1))]).toEqual([0, 0, 40, 100]);
  });

  it('is kept up to the limit and not after the end', () => {
    const recording = new Recording(1);
    recording.add(new Int16Array(12_000).fill(1));
    expect([recording.seconds, recording.full]).toEqual([0.75, false]);
    recording.add(new Int16Array(12_000).fill(2));
    expect([recording.length, recording.full]).toEqual([16_000, true]);
    expect([...recording.slice(11_999, 12_001)]).toEqual([1, 2]);
    const short = new Recording(1);
    short.end();
    short.add(new Int16Array(10));
    expect([short.length, short.ended]).toEqual([0, true]);
  });
});

describe('what a model hears next', () => {
  it('waits for a second of sound, then for half a second more', () => {
    expect(nextStretch(0, 0, s(0.9), false)).toBeNull();
    expect(nextStretch(0, 0, s(1), false)).toEqual({ from: 0, to: s(1), full: false, last: false });
    expect(nextStretch(0, s(1), s(1.4), false)).toBeNull();
    expect(nextStretch(0, s(1), s(1.5), false)).toMatchObject({ to: s(1.5) });
  });

  it('takes the rest when nothing more will come, unless it holds no word', () => {
    expect(nextStretch(s(3), s(3.4), s(3.5), true)).toEqual({ from: s(3), to: s(3.5), full: false, last: true });
    expect(nextStretch(s(3), s(3), s(3.1), true)).toBeNull();
    expect(nextStretch(s(3), s(3), s(3), false)).toBeNull();
  });

  it('catches up in stretches of 20 seconds', () => {
    expect(nextStretch(0, 0, s(50), true)).toEqual({ from: 0, to: s(20), full: true, last: false });
    expect(nextStretch(s(40), s(40), s(50), true)).toEqual({ from: s(40), to: s(50), full: false, last: true });
  });
});

describe('which words are final', () => {
  const stretch = (over = {}) => ({ from: s(10), to: s(15), full: false, last: false, ...over });

  it('a line with enough sound after it is; one still going on is not', () => {
    const lines = [line(0, 2000, 'Namaste ji'), line(2000, 4500, 'booking confirm')];
    expect(settle(lines, stretch())).toEqual({ final: [lines[0]], pending: [lines[1]], next: s(12) });
    expect(settle([lines[0]], stretch())).toEqual({ final: [lines[0]], pending: [], next: s(12) });
    expect(settle([lines[1]], stretch())).toEqual({ final: [], pending: [lines[1]], next: s(10) });
  });

  it('a line without a length never moves on', () => {
    expect(settle([line(0, 0, 'x')], stretch())).toMatchObject({ final: [], next: s(10) });
  });

  it('at the end everything is', () => {
    const lines = [line(0, 4900, 'all of it')];
    expect(settle(lines, stretch({ last: true }))).toEqual({ final: lines, pending: [], next: s(15) });
  });

  it('one line as long as a stretch can be is closed, so it goes on', () => {
    const lines = [line(0, 19_900, 'without a breath')];
    expect(settle(lines, stretch({ to: s(30), full: true }))).toEqual({ final: lines, pending: [], next: s(30) });
  });

  it('silence is left behind once there is enough of it', () => {
    expect(settle([], stretch()).next).toBe(s(10));
    expect(settle([], stretch({ to: s(17) })).next).toBe(s(16));
    expect(settle([], stretch({ to: s(30), full: true })).next).toBe(s(30));
  });
});

const audio = { block: (_block: Float32Array): void => undefined, closed: 0, resumed: vi.fn(), module: vi.fn() };
const track = { stop: vi.fn(), onended: null as null | (() => void) };
const getUserMedia = vi.fn();
const answer = vi.fn();
interface Asked {
  model: string;
  language: string;
  samples: number;
  token: string | null;
}
const asked: Asked[] = [];

class FakeContext {
  sampleRate = RATE;
  audioWorklet = { addModule: audio.module };
  createMediaStreamSource = () => ({ connect: vi.fn() });
  resume = audio.resumed;
  close = () => {
    audio.closed += 1;
    return audio.closed === 1 ? Promise.resolve() : Promise.reject(new Error('closed already'));
  };
}

class FakeNode {
  port = {
    set onmessage(handler: (event: { data: Float32Array }) => void) {
      audio.block = (data) => handler({ data });
    },
  };
}

/** Say something for this many tenths of a second. */
const speak = (tenths: number) =>
  act(() => {
    for (let index = 0; index < tenths; index += 1) audio.block(new Float32Array(RATE / 10).fill(0.1));
  });

const piece = (over = {}) => ({ model: 'small', language: 'hi', language_probability: 0.9, audio_ms: 1000, load_ms: 0, run_ms: 300, segments: [], ...over });
const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const refused = (status: number, body: unknown) => ({ ok: false, status, json: async () => body });

const seed = (models: unknown[]) => {
  ops.q.WhisperModels = { data: { whisperModels: models } };
};
const pane = (name: string) => within(screen.getByTestId(`live-${name}`));
const startTest = async () => {
  fireEvent.click(screen.getByRole('button', { name: /Start/ }));
  await screen.findByRole('button', { name: 'Stop' });
};
const stopTest = () => fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
const LONG = { timeout: 5000 };

beforeEach(() => {
  resetOps();
  vi.clearAllMocks();
  asked.length = 0;
  audio.closed = 0;
  audio.module.mockReset().mockResolvedValue(undefined);
  audio.resumed.mockReset().mockResolvedValue(undefined);
  answer.mockReset().mockResolvedValue(ok(piece()));
  track.onended = null;
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [track] });
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('AudioWorkletNode', FakeNode);
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } });
  Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
  vi.stubGlobal('fetch', (href: string, init: RequestInit) => {
    const address = new URL(href);
    const request = { model: address.pathname.split('/').at(-1) ?? '', language: address.searchParams.get('language') ?? '', samples: (init.body as Int16Array).length, token: new Headers(init.headers).get('authorization') };
    asked.push(request);
    return answer(request);
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('the page', () => {
  it('waits, and says why it could not load', () => {
    ops.q.WhisperModels = { loading: true };
    const { unmount } = renderWithProviders(<LivePage />);
    expect(screen.getByRole('status')).toBeInTheDocument();
    unmount();
    ops.q.WhisperModels = { error: new Error('switched off') };
    renderWithProviders(<LivePage />);
    expect(screen.getByText(/switched off/)).toBeInTheDocument();
  });

  it('offers the downloaded models only, the active one chosen, and the way to download one', async () => {
    seed([model('tiny', { installed: false })]);
    const { unmount } = renderWithProviders(<LivePage />);
    expect(screen.getByRole('link', { name: 'Open Model Management' })).toHaveAttribute('href', '/speech/models');
    expect(screen.queryByRole('button', { name: 'Start speaking' })).toBeNull();
    unmount();
    seed([model('small'), model('turbo', { active: true }), model('tiny', { installed: false })]);
    renderWithProviders(<LivePage />);
    expect(screen.getByRole('combobox', { name: 'Model to test' })).toHaveTextContent('turbo (active)');
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Model to test' }));
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['small', 'turbo (active)']);
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(screen.queryByText(/Stopped at/)).toBeNull();
  });

  it('tests only the one model chosen', async () => {
    seed([model('turbo', { active: true }), model('small')]);
    renderWithProviders(<LivePage />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Model to test' }));
    fireEvent.click(screen.getByRole('option', { name: 'small' }));
    await startTest();
    speak(10);
    stopTest();
    expect(await pane('small').findByText('Done', undefined, LONG)).toBeInTheDocument();
    expect(screen.queryByTestId('live-turbo')).toBeNull();
    expect(new Set(asked.map((request) => request.model))).toEqual(new Set(['small']));
  });
});

describe('the microphone', () => {
  beforeEach(() => seed([model('small', { active: true })]));

  it('is let go when stopped, with what was said', async () => {
    renderWithProviders(<LivePage />);
    await startTest();
    speak(12);
    expect(screen.getByText('Listening, 0:01 of 5:00')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Microphone level' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.getByRole('combobox', { name: 'Model to test' })).toHaveAttribute('aria-disabled', 'true');
    stopTest();
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(audio.closed).toBe(1);
    expect(screen.getByText('Stopped at 0:01')).toBeInTheDocument();
    expect(await pane('small').findByText('Done', undefined, LONG)).toBeInTheDocument();
  });

  it('is let go when the time is up', async () => {
    renderWithProviders(<LivePage />);
    await startTest();
    speak(3000);
    expect(screen.getByText('Stopped at 5:00')).toBeInTheDocument();
    expect(track.stop).toHaveBeenCalledTimes(1);
  });

  it('is let go when the page is left, also while it is still being asked for', async () => {
    const { unmount } = renderWithProviders(<LivePage />);
    await startTest();
    unmount();
    expect(track.stop).toHaveBeenCalledTimes(1);
    let give = (_stream: unknown): void => undefined;
    getUserMedia.mockReturnValueOnce(new Promise((resolve) => { give = resolve; }));
    const second = renderWithProviders(<LivePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
    second.unmount();
    await act(async () => give({ getTracks: () => [track] }));
    await waitFor(() => expect(track.stop).toHaveBeenCalledTimes(2));
  });

  it('unplugged is said, and what was said until then is still read', async () => {
    renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    act(() => track.onended?.());
    expect(screen.getByText(/was disconnected/)).toBeInTheDocument();
    expect(await pane('small').findByText('Done', undefined, LONG)).toBeInTheDocument();
    expect(asked.at(-1)?.samples).toBe(s(1));
  });

  it('refused or broken is said, and nothing is left open', async () => {
    getUserMedia.mockRejectedValueOnce(new Error('no'));
    renderWithProviders(<LivePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
    expect(await screen.findByText(/could not be used/)).toBeInTheDocument();
    expect(track.stop).not.toHaveBeenCalled();
    audio.module.mockRejectedValueOnce(new Error('blocked'));
    fireEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
    await waitFor(() => expect(track.stop).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('live-small')).toBeNull();
  });

  it('is not asked for in a browser that cannot', async () => {
    vi.stubGlobal('AudioWorkletNode', undefined);
    renderWithProviders(<LivePage />);
    fireEvent.click(screen.getByRole('button', { name: 'Start speaking' }));
    expect(await screen.findByText('This browser cannot record from a microphone.')).toBeInTheDocument();
    expect(getUserMedia).not.toHaveBeenCalled();
  });
});

describe('the models', () => {
  it('reads what is said, shows what may still change apart, and ends with all of it', async () => {
    seed([model('small'), model('turbo', { active: true })]);
    answer.mockImplementation(async ({ model: name, samples }: Asked) =>
      ok(piece({ model: name, load_ms: name === 'small' ? 2500 : 0, run_ms: samples / 32, audio_ms: samples / 16, segments: [line(0, 1000, `${name} namaste`), line(2000, 2900, `${name} booking`)] }))
    );
    renderWithProviders(<LivePage />);
    await startTest();
    speak(30);
    expect(await pane('turbo').findByText('turbo booking', undefined, LONG)).toBeInTheDocument();
    expect(pane('turbo').getByRole('log')).toHaveTextContent(/^turbo namaste$/);
    expect(pane('turbo').getByText('Listening')).toBeInTheDocument();
    expect(pane('turbo').queryByText(/Loaded in/)).toBeNull();
    stopTest();
    for (const name of ['turbo']) {
      expect(await pane(name).findByText('Done', undefined, LONG)).toBeInTheDocument();
      // The first second is never read again: the last stretch is the two seconds after it.
      expect(pane(name).getByRole('log')).toHaveTextContent(`${name} namaste ${name} namaste ${name} booking`);
      for (const fact of ['Speed 0.5x real time', 'Language hi', 'Confidence 80%', '6 words']) expect(pane(name).getByText(fact)).toBeInTheDocument();
      expect(asked.filter((request) => request.model === name).map((request) => request.samples)).toEqual([s(3), s(2)]);
    }
    expect(new Set(asked.map((request) => request.token))).toEqual(new Set(['Bearer token-1']));
    // The language is worked out once, from the first words heard.
    expect(asked.map((request) => request.language)).toEqual(['auto', 'hi']);
    expect(screen.queryByTestId('live-small')).toBeNull();
  });

  it('a chosen language is the one asked for, and silence says nothing was heard', async () => {
    seed([model('small')]);
    renderWithProviders(<LivePage />);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Language' }));
    fireEvent.click(screen.getByRole('option', { name: /Hinglish/ }));
    await startTest();
    // Under a second: too short to read while still listening, so the one read is the last, on Stop.
    speak(5);
    stopTest();
    expect(await pane('small').findByText('Done', undefined, LONG)).toBeInTheDocument();
    expect(pane('small').getByText('Nothing heard yet.')).toBeInTheDocument();
    expect(pane('small').queryByText(/Language/)).toBeNull();
    expect(pane('small').queryByRole('button', { name: 'Copy the text' })).toBeNull();
    expect(asked.map((request) => request.language)).toEqual(['hinglish']);
  });

  it('a busy one waits its turn and reads the same stretch then', async () => {
    seed([model('small')]);
    answer.mockResolvedValueOnce(refused(429, { error: 'QUEUE_FULL', message: 'Another model is being tested.' })).mockResolvedValue(ok(piece({ segments: [line(0, 900, 'ek do teen')] })));
    renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    expect(await pane('small').findByText('Waiting for another model', undefined, LONG)).toBeInTheDocument();
    stopTest();
    expect(await pane('small').findByText('ek do teen', undefined, LONG)).toBeInTheDocument();
    expect(asked.map((request) => request.samples)).toEqual([s(1), s(1)]);
  });

  it('a slow one says how far behind it is, then catches up', async () => {
    seed([model('small')]);
    const replies: ((body: unknown) => void)[] = [];
    answer.mockImplementation(() => new Promise((resolve) => { replies.push(resolve); }));
    renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    await waitFor(() => expect(asked).toHaveLength(1), LONG);
    speak(30);
    stopTest();
    await act(async () => replies[0](ok(piece())));
    expect(pane('small').getByText('Behind by 3 s')).toBeInTheDocument();
    expect(pane('small').getByText('Catching up')).toBeInTheDocument();
    await waitFor(() => expect(replies).toHaveLength(2), LONG);
    await act(async () => replies[1](ok(piece())));
    expect(await pane('small').findByText('Done', undefined, LONG)).toBeInTheDocument();
    expect(pane('small').queryByText(/Behind by/)).toBeNull();
    expect(asked.at(-1)?.samples).toBe(s(4));
  });

  it('a busy one stops waiting once nobody speaks any more, and says why', async () => {
    seed([model('small')]);
    const replies: ((body: unknown) => void)[] = [];
    answer.mockImplementation(() => new Promise((resolve) => { replies.push(resolve); }));
    renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    await waitFor(() => expect(replies).toHaveLength(1), LONG);
    stopTest();
    await act(async () => replies[0](refused(429, { error: 'QUEUE_FULL', message: 'Another model is being tested.' })));
    expect(await pane('small').findByText('Another model is being tested.')).toBeInTheDocument();
    expect(pane('small').getByText('Stopped')).toBeInTheDocument();
    expect(asked).toHaveLength(1);
  });

  it('a failed one says why and goes on from there when asked', async () => {
    seed([model('tiny', { active: true })]);
    answer.mockResolvedValue(refused(503, { message: 'There is not enough free memory.' }));
    renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    expect(await pane('tiny').findByText('There is not enough free memory.', undefined, LONG)).toBeInTheDocument();
    stopTest();
    expect(pane('tiny').getByText('Stopped')).toBeInTheDocument();
    answer.mockResolvedValue(ok(piece({ segments: [line(0, 900, 'ab chala')] })));
    fireEvent.click(pane('tiny').getByRole('button', { name: 'Try again' }));
    expect(await pane('tiny').findByText('ab chala', undefined, LONG)).toBeInTheDocument();
    expect(pane('tiny').queryByRole('alert')).toBeNull();
  });

  it.each([
    ['a refusal without words', () => answer.mockResolvedValueOnce({ ok: false, status: 502, json: async () => { throw new Error('html'); } }), 'HTTP 502'],
    ['a lost connection', () => answer.mockRejectedValueOnce(new TypeError('Failed to fetch')), 'That did not work'],
  ])('%s is still told', async (_name, arrange, words) => {
    seed([model('small')]);
    arrange();
    renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    expect(await pane('small').findByText(words, undefined, LONG)).toBeInTheDocument();
  });

  it('a new test starts clean, and an answer to the old one changes nothing', async () => {
    seed([model('small')]);
    let late = (_body: unknown): void => undefined;
    answer.mockReturnValueOnce(new Promise((resolve) => { late = resolve; }));
    renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    await waitFor(() => expect(asked).toHaveLength(1), LONG);
    stopTest();
    fireEvent.click(screen.getByRole('button', { name: 'Start again' }));
    await screen.findByRole('button', { name: 'Stop' });
    await act(async () => late(ok(piece({ segments: [line(0, 500, 'purana')] }))));
    expect(screen.queryByText(/purana/)).toBeNull();
    expect(pane('small').getByText('Nothing heard yet.')).toBeInTheDocument();
    stopTest();
  });

  it('an old request that breaks after leaving is not an error', async () => {
    seed([model('small')]);
    let breakIt = (_error: Error): void => undefined;
    answer.mockReturnValueOnce(new Promise((_resolve, reject) => { breakIt = reject; }));
    const { unmount } = renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    await waitFor(() => expect(asked).toHaveLength(1), LONG);
    unmount();
    await act(async () => breakIt(new DOMException('aborted', 'AbortError')));
    expect(asked).toHaveLength(1);
  });

  it('gives its words to the clipboard, or says it could not', async () => {
    seed([model('small')]);
    answer.mockResolvedValue(ok(piece({ segments: [line(0, 900, 'copy karo')] })));
    renderWithProviders(<LivePage />);
    await startTest();
    speak(10);
    stopTest();
    const button = await pane('small').findByRole('button', { name: 'Copy the text' }, LONG);
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifySuccess).toHaveBeenCalledWith('The text is copied'));
    const { writeText } = globalThis.navigator.clipboard;
    expect(writeText).toHaveBeenCalledWith('copy karo');
    vi.mocked(writeText).mockRejectedValueOnce(new Error('no permission'));
    fireEvent.click(button);
    await waitFor(() => expect(ops.notifyError).toHaveBeenCalledWith('The text could not be copied'));
  });
});
