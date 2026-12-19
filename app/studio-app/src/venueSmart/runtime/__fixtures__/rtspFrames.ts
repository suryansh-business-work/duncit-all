import type { RtspFramesModule, RtspStreamStateEvent } from '../../../../modules/venue-rtsp-frames';

export interface FakeRtspFrames extends RtspFramesModule {
  open: jest.Mock;
  setFps: jest.Mock;
  readFrame: jest.Mock;
  readJpeg: jest.Mock;
  close: jest.Mock;
  /** What the native side would send on `onStreamState`. */
  emit: (event: RtspStreamStateEvent) => void;
  /** Listeners still subscribed. */
  listening: () => number;
}

/** The native stream module as jest sees it: opens nothing, emits what the test says. */
export function fakeRtspFrames(maxStreams = 4): FakeRtspFrames {
  let listeners: ((event: RtspStreamStateEvent) => void)[] = [];
  return {
    maxStreams,
    frameSize: 320,
    isSupported: jest.fn().mockReturnValue(true),
    open: jest.fn(),
    setFps: jest.fn(),
    readFrame: jest.fn().mockReturnValue(0),
    readJpeg: jest.fn().mockReturnValue(null),
    close: jest.fn(),
    addListener: (_name, listener) => {
      listeners = [...listeners, listener];
      return {
        remove: () => {
          listeners = listeners.filter((one) => one !== listener);
        },
      };
    },
    emit: (event) => {
      for (const listener of listeners) listener(event);
    },
    listening: () => listeners.length,
  };
}
