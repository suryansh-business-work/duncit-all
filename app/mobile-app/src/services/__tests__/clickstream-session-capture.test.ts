import { AppState } from 'react-native';
import type { ProductTracker } from '@duncit/user-core';

import { clickstreamConfig, gateWith } from '@/utils/clickstream-fixture';
import { recordingRules } from '../clickstream/recordingControl';
import { createSessionCapture } from '../clickstream/sessionCapture';
import { uploadRecordingBatch, uploadReplayChunk } from '../clickstream/upload';

jest.mock('../clickstream/recordingControl', () => ({
  recordingRules: jest.fn(),
  captureRoot: jest.fn(async () => 'FRAME'),
  batteryPercent: jest.fn(async () => 90),
}));
jest.mock('../clickstream/upload', () => ({
  uploadReplayChunk: jest.fn(async () => ({ stored: true, reason: null })),
  uploadRecordingBatch: jest.fn(async () => ({ stored: true, stop: false, reason: null })),
}));
jest.mock('../clickstream/gate', () => ({ currentNetwork: () => 'wifi' }));

const rules = jest.mocked(recordingRules);
const flush = () => new Promise((resolve) => setImmediate(resolve));
const RULES = clickstreamConfig().recording;

function setup(features: string[] = ['ui_state_delta']) {
  let screen = 'PodDetails';
  const tracker = {
    sessionId: () => 's1',
    currentScreen: () => screen,
  } as unknown as ProductTracker;
  const track = jest.fn();
  const capture = createSessionCapture({
    gate: gateWith(features),
    tracker: () => tracker,
    track,
    window: () => ({ width: 400, height: 800 }),
    consent: () => true,
  });
  return { capture, track, goTo: (name: string) => (screen = name) };
}

beforeEach(() => {
  jest.clearAllMocks();
  Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
});

describe('createSessionCapture', () => {
  it('starts recording a screen the rules allow and sends its frames, ending it on leaving the screen', async () => {
    jest.useFakeTimers();
    rules.mockResolvedValue(RULES);
    const { capture } = setup();
    capture.sync();
    await jest.advanceTimersByTimeAsync(0);
    expect(rules).toHaveBeenCalledWith(
      expect.objectContaining({ screen: 'PodDetails', consent: true, network: 'wifi' }),
    );
    await jest.advanceTimersByTimeAsync(500);
    capture.leaveScreen();
    await jest.advanceTimersByTimeAsync(0);
    expect(uploadRecordingBatch).toHaveBeenCalledWith(
      expect.objectContaining({ screen: 'PodDetails', final: true }),
    );
    jest.useRealTimers();
  });

  it('logs a recording upload that fails and carries on', async () => {
    jest.useFakeTimers();
    rules.mockResolvedValue(RULES);
    jest.mocked(uploadRecordingBatch).mockRejectedValueOnce(new Error('offline'));
    const { capture } = setup();
    capture.sync();
    await jest.advanceTimersByTimeAsync(500);
    capture.background();
    await jest.advanceTimersByTimeAsync(0);
    expect(uploadRecordingBatch).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });

  it('records nothing when the rules say no, the screen changed meanwhile, or the app left the front', async () => {
    rules.mockResolvedValueOnce(null);
    const { capture, goTo } = setup();
    capture.sync();
    await flush();
    rules.mockImplementationOnce(async () => {
      goTo('Home');
      return RULES;
    });
    capture.sync();
    await flush();
    goTo('PodDetails');
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    rules.mockResolvedValueOnce(RULES);
    capture.sync();
    await flush();
    capture.background();
    await flush();
    expect(uploadRecordingBatch).not.toHaveBeenCalled();
  });

  it('logs when the recording decision itself fails', async () => {
    rules.mockRejectedValueOnce(new Error('battery module broke'));
    const { capture } = setup();
    expect(() => capture.sync()).not.toThrow();
    await flush();
    expect(uploadRecordingBatch).not.toHaveBeenCalled();
  });

  it('feeds taps and the tracked views’ boxes to the UI-state replay, sent as the app goes to the background', async () => {
    rules.mockResolvedValue(null);
    const { capture } = setup();
    capture.sync();
    capture.touch({ x: 0.5, y: 0.5 });
    capture.exposure.register('pod-a', {
      node: { measureInWindow: (callback) => callback(0, 0, 200, 80) },
      entity: { entity_type: 'pod' },
    });
    await new Promise((resolve) => setTimeout(resolve, 150));
    capture.background();
    await flush();
    expect(uploadReplayChunk).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'UI_STATE', event_count: 2 }),
    );
  });
});
