import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';
import { loudness, Recording, toPcm16k } from './live.audio';

export type MicrophoneProblem = 'UNSUPPORTED' | 'PERMISSION' | 'LOST' | null;

const WORKLET = `${import.meta.env.BASE_URL}live-microphone.worklet.js`;

interface Open {
  stream: MediaStream;
  context: AudioContext | null;
  recording: Recording;
}

function release({ stream, context, recording }: Open): void {
  recording.end();
  stream.getTracks().forEach((track) => {
    track.onended = null;
    track.stop();
  });
  context?.close().catch((error: unknown) => logs.portal.tech.warn('SpeechLive', 'close', { error }));
}

const supported = (): boolean => typeof AudioContext !== 'undefined' && typeof AudioWorkletNode !== 'undefined' && Boolean(navigator.mediaDevices);

/** Connect the microphone to a worklet that hands over its sound block by block. */
async function listen(stream: MediaStream, context: AudioContext, onBlock: (block: Float32Array) => void): Promise<void> {
  await context.audioWorklet.addModule(WORKLET);
  const node = new AudioWorkletNode(context, 'live-microphone', { numberOfOutputs: 0 });
  node.port.onmessage = (event: MessageEvent<Float32Array>) => onBlock(event.data);
  context.createMediaStreamSource(stream).connect(node);
  // A browser may start it paused until it is told the person pressed something.
  await context.resume();
}

/**
 * The microphone, as a recording that grows while somebody speaks. It is asked
 * for only when the person presses start, and let go as soon as they stop, the
 * time is up, it is unplugged or the page is left.
 */
export function useMicrophone() {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<MicrophoneProblem>(null);
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0);
  const open = useRef<Open | null>(null);
  const gone = useRef(false);

  const stop = useCallback(() => {
    if (open.current) release(open.current);
    open.current = null;
    setListening(false);
    setLevel(0);
  }, []);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      if (open.current) release(open.current);
      open.current = null;
    };
  }, []);

  /** Resolves to the recording, or null when there is no microphone to listen to. */
  const start = useCallback(async (): Promise<Recording | null> => {
    setProblem(null);
    if (!supported()) {
      setProblem('UNSUPPORTED');
      return null;
    }
    let mine: Open | null = null;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      const recording = new Recording();
      mine = { stream, context: null, recording };
      const context = new AudioContext();
      mine.context = context;
      setSeconds(0);
      await listen(stream, context, (block) => {
        recording.add(toPcm16k(block, context.sampleRate));
        setSeconds(recording.seconds);
        setLevel(loudness(block));
        if (recording.full) stop();
      });
    } catch (error) {
      logs.portal.tech.warn('SpeechLive', 'microphone', { error });
      if (mine) release(mine);
      setProblem('PERMISSION');
      return null;
    }
    if (gone.current) {
      release(mine);
      return null;
    }
    mine.stream.getTracks().forEach((track) => {
      track.onended = () => {
        setProblem('LOST');
        stop();
      };
    });
    open.current = mine;
    setListening(true);
    return mine.recording;
  }, [stop]);

  return { listening, problem, seconds, level, start, stop };
}
