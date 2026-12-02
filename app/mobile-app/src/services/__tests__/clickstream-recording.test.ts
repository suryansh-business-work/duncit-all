import { createClickstreamGate } from '@duncit/user-core';

import { clickstreamConfig, gateWith } from '@/utils/clickstream-fixture';
import { createScreenRecorder, type Rules } from '../clickstream/recording';
import { recordingRules } from '../clickstream/recordingControl';
import type { RecordingAnswer, RecordingBatch } from '../clickstream/upload';

const RULES: Rules = clickstreamConfig().recording;
const flush = () => new Promise((resolve) => setImmediate(resolve));
const STORED: RecordingAnswer = { stored: true, stop: false, reason: null };

/** A recorder on a fake clock with a hand-cranked frame timer. */
function setup(answer: RecordingAnswer | null = STORED, frame: string | null = 'JPEGDATA') {
  let time = 10_000;
  let tick: (() => void) | null = null;
  const cleared: unknown[] = [];
  const batches: RecordingBatch[] = [];
  const upload = jest.fn(async (batch: RecordingBatch) => {
    batches.push(batch);
    return answer;
  });
  const capture = jest.fn(async () => frame);
  const recorder = createScreenRecorder({
    capture,
    upload,
    window: () => ({ width: 400, height: 800 }),
    sessionId: () => 's1',
    now: () => time,
    setInterval: (run) => {
      tick = run;
      return 'timer';
    },
    clearInterval: (handle) => cleared.push(handle),
    newKey: () => 'recording-key-1',
  });
  const frameAt = async (ms: number) => {
    time = 10_000 + ms;
    tick?.();
    await flush();
  };
  return { recorder, upload, capture, batches, cleared, frameAt };
}

describe('createScreenRecorder', () => {
  it('captures at the rules’ size, and sends what it holds as the final batch when stopped', async () => {
    const { recorder, capture, batches, frameAt, cleared } = setup();
    recorder.start('PodDetails', RULES);
    expect(recorder.recordingScreen()).toBe('PodDetails');
    await frameAt(500);
    await frameAt(1_000);
    expect(capture).toHaveBeenCalledWith(200, 400);
    recorder.stop();
    await flush();
    expect(cleared).toEqual(['timer']);
    expect(recorder.recordingScreen()).toBeNull();
    expect(batches).toHaveLength(1);
    expect(batches[0]).toMatchObject({
      recording_key: 'recording-key-1',
      session_id: 's1',
      screen: 'PodDetails',
      seq: 0,
      fps: 2,
      width: 200,
      height: 400,
      final: true,
      started_at: new Date(10_000).toISOString(),
      frames: [
        { t_ms: 500, data_b64: 'JPEGDATA' },
        { t_ms: 1_000, data_b64: 'JPEGDATA' },
      ],
    });
  });

  it('sends a batch every ten seconds of frames, numbered, and closes with the last frame', async () => {
    const { recorder, batches, frameAt } = setup();
    recorder.start('PodDetails', { ...RULES, fps: 1 });
    for (let second = 1; second <= 10; second += 1) await frameAt(second * 1_000);
    expect(batches).toHaveLength(1);
    expect(batches[0]?.frames).toHaveLength(10);
    expect(batches[0]?.final).toBe(false);
    recorder.stop();
    await flush();
    // Nothing new since: the closing batch repeats the last frame so the server hears it end.
    expect(batches[1]).toMatchObject({ seq: 1, final: true, frames: [{ t_ms: 10_000 }] });
  });

  it('stops for good when the server says stop', async () => {
    const { recorder, batches, frameAt } = setup({
      stored: false,
      stop: true,
      reason: 'USER_LIMIT',
    });
    recorder.start('PodDetails', { ...RULES, fps: 1 });
    for (let second = 1; second <= 10; second += 1) await frameAt(second * 1_000);
    expect(recorder.recordingScreen()).toBeNull();
    await frameAt(11_000);
    expect(batches).toHaveLength(1);
  });

  it('stops at the longest recording the rules allow', async () => {
    const { recorder, batches, frameAt } = setup();
    recorder.start('PodDetails', { ...RULES, max_duration_seconds: 2 });
    await frameAt(1_000);
    await frameAt(2_000);
    expect(recorder.recordingScreen()).toBeNull();
    await flush();
    expect(batches[0]).toMatchObject({ final: true, frames: [{ t_ms: 1_000 }] });
  });

  it('stops once it has sent as many bytes as the rules allow', async () => {
    const { recorder, batches, frameAt } = setup();
    recorder.start('PodDetails', { ...RULES, fps: 1, max_bytes: 8, upload_max_bytes: 10 });
    // 8 bytes is 80% of the batch limit: the batch leaves at once, and reaches the size limit.
    await frameAt(1_000);
    await frameAt(2_000);
    expect(recorder.recordingScreen()).toBeNull();
    expect(batches[0]).toMatchObject({ seq: 0, final: false });
  });

  it('ends the recording of one screen when another starts, and ignores a start on the same screen', async () => {
    const { recorder, batches, frameAt } = setup();
    recorder.start('A', RULES);
    recorder.start('A', RULES);
    await frameAt(500);
    recorder.start('B', RULES);
    await flush();
    expect(batches[0]).toMatchObject({ screen: 'A', final: true });
    expect(recorder.recordingScreen()).toBe('B');
  });

  it('skips frames it cannot take and sends nothing for an empty recording', async () => {
    const { recorder, batches, frameAt } = setup(STORED, null);
    recorder.start('A', RULES);
    await frameAt(500);
    recorder.stop();
    recorder.stop();
    await flush();
    expect(batches).toHaveLength(0);
  });

  it('keeps recording after an upload that did not get through', async () => {
    const { recorder, frameAt } = setup(null);
    recorder.start('A', { ...RULES, fps: 1 });
    for (let second = 1; second <= 11; second += 1) await frameAt(second * 1_000);
    expect(recorder.recordingScreen()).toBe('A');
  });

  it('clamps the frame rate and scale to what the server takes', () => {
    let every = 0;
    const recorder = createScreenRecorder({
      capture: jest.fn(async () => null),
      upload: jest.fn(async () => null),
      window: () => ({ width: 400, height: 800 }),
      sessionId: () => 's',
      setInterval: (_run, ms) => {
        every = ms;
        return 1;
      },
      clearInterval: jest.fn(),
    });
    recorder.start('A', { ...RULES, fps: 30, resolution_scale: 5 });
    expect(every).toBe(200);
    recorder.stop();
  });
});

describe('recordingRules', () => {
  const recordable = {
    screen_rules: [{ screen: 'PodDetails', all_off: false, events_off: [], record: true }],
  };
  const context = (over: Partial<Parameters<typeof recordingRules>[0]> = {}) => ({
    gate: gateWith(['screen_recording'], recordable),
    screen: 'PodDetails',
    consent: true,
    network: 'wifi',
    battery: async () => 80,
    ...over,
  });

  it('records only a screen a rule names, with consent and the switch on', async () => {
    await expect(recordingRules(context())).resolves.toEqual(RULES);
    await expect(recordingRules(context({ screen: 'Home' }))).resolves.toBeNull();
    await expect(recordingRules(context({ consent: false }))).resolves.toBeNull();
    await expect(recordingRules(context({ gate: gateWith([], recordable) }))).resolves.toBeNull();
  });

  it('records nothing before the first config', async () => {
    await expect(recordingRules(context({ gate: createClickstreamGate() }))).resolves.toBeNull();
  });

  it('keeps to Wi-Fi and the battery floor when the rules say so', async () => {
    const strict = { ...recordable, recording: { ...RULES, wifi_only: true, min_battery_pct: 30 } };
    const gate = gateWith(['screen_recording'], strict);
    await expect(recordingRules(context({ gate, network: 'cellular' }))).resolves.toBeNull();
    await expect(recordingRules(context({ gate, battery: async () => 20 }))).resolves.toBeNull();
    await expect(recordingRules(context({ gate, battery: async () => null }))).resolves.toBeNull();
    await expect(recordingRules(context({ gate }))).resolves.toEqual(strict.recording);
  });
});
