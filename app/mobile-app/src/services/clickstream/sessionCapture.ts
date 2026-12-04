import { AppState } from 'react-native';
import type { ClickstreamGate, ProductTracker } from '@duncit/user-core';
import { logs } from '@duncit/logs';

import { createExposure } from './exposure';
import { currentNetwork } from './gate';
import { createScreenRecorder } from './recording';
import { batteryPercent, captureRoot, recordingRules } from './recordingControl';
import { createUiStateReplay } from './replay';
import { uploadRecordingBatch, uploadReplayChunk, type RecordingBatch } from './upload';

/**
 * What the app captures per screen beyond single events: exposure of the
 * tracked views, the UI-state replay (fed by their boxes and the taps), and
 * screen recording. `sync` re-decides replay and recording after a screen
 * change, a config refresh, a consent change or the app coming back;
 * `leaveScreen` and `background` end what belongs to the screen or the
 * foreground.
 */

interface SessionCaptureOptions {
  gate: ClickstreamGate;
  tracker: () => ProductTracker;
  track: ProductTracker['track'];
  window: () => { width: number; height: number };
  consent: () => boolean;
}

export function createSessionCapture(options: SessionCaptureOptions) {
  const sessionId = () => options.tracker().sessionId();
  const screen = () => options.tracker().currentScreen();
  const replay = createUiStateReplay({
    gate: options.gate,
    sessionId,
    screen,
    upload: uploadReplayChunk,
  });
  const exposure = createExposure({
    track: options.track,
    screen,
    window: options.window,
    onLayout: replay.layout,
  });
  const recorder = createScreenRecorder({
    capture: captureRoot,
    upload: (batch: RecordingBatch) =>
      uploadRecordingBatch(batch).catch((error: unknown) => {
        logs.mobileApp.warn('clickstream', 'recordingUpload', { error });
        return null;
      }),
    window: options.window,
    sessionId,
  });

  const syncRecording = async () => {
    const target = screen();
    const rules = await recordingRules({
      gate: options.gate,
      screen: target,
      consent: options.consent(),
      network: currentNetwork(),
      battery: batteryPercent,
    });
    // Decided for a screen that is no longer on top, or with the app gone to the background.
    if (screen() !== target || AppState.currentState !== 'active') return;
    if (rules) recorder.start(target, rules);
    else recorder.stop();
  };

  return {
    exposure,
    touch: replay.touch,
    sync(): void {
      replay.sync();
      syncRecording().catch((error: unknown) =>
        logs.mobileApp.warn('clickstream', 'recording', { error }),
      );
    },
    leaveScreen(): void {
      exposure.hideAll();
      recorder.stop();
    },
    background(): void {
      exposure.hideAll();
      replay.flush();
      recorder.stop();
    },
  };
}
