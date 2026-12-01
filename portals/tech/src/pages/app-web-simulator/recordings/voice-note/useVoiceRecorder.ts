import { useCallback, useEffect, useRef, useState } from 'react';
import { logs } from '@duncit/logs';

/** The sound formats Uploads keeps as sound. A WebM would be kept as a video, which is not a voice note. */
const FORMATS = [
  { mime: 'audio/mp4', extension: 'm4a' },
  { mime: 'audio/ogg', extension: 'ogg' },
] as const;

export interface VoiceClip {
  blob: Blob;
  mime: string;
  extension: string;
  /** An address the preview plays from; gone when the clip is dropped. */
  preview: string;
}

export type VoiceProblem = 'UNSUPPORTED' | 'PERMISSION' | 'EMPTY' | null;

const supportedFormat = () =>
  typeof MediaRecorder === 'undefined' || !navigator.mediaDevices ? undefined : FORMATS.find(({ mime }) => MediaRecorder.isTypeSupported(mime));

const release = (recorder: MediaRecorder | null): void => recorder?.stream.getTracks().forEach((track) => track.stop());

/**
 * Records one voice note. The microphone is asked for only when the person
 * presses record, and is let go as soon as the note ends or the page does.
 */
export function useVoiceRecorder() {
  const [recording, setRecording] = useState(false);
  const [clip, setClip] = useState<VoiceClip | null>(null);
  const [problem, setProblem] = useState<VoiceProblem>(null);
  const recorder = useRef<MediaRecorder | null>(null);

  useEffect(() => () => release(recorder.current), []);
  useEffect(() => () => {
    if (clip) URL.revokeObjectURL(clip.preview);
  }, [clip]);

  const start = useCallback(async () => {
    setProblem(null);
    const format = supportedFormat();
    if (!format) {
      setProblem('UNSUPPORTED');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const next = new MediaRecorder(stream, { mimeType: format.mime });
      const parts: Blob[] = [];
      next.ondataavailable = (event) => parts.push(event.data);
      next.onstop = () => {
        release(next);
        const blob = new Blob(parts, { type: format.mime });
        setRecording(false);
        if (blob.size > 0) setClip({ blob, ...format, preview: URL.createObjectURL(blob) });
        else setProblem('EMPTY');
      };
      recorder.current = next;
      next.start();
      setRecording(true);
    } catch (error) {
      logs.portal.tech.warn('SimulatorVoiceNote', 'microphone', { error });
      setProblem('PERMISSION');
    }
  }, []);

  const stop = useCallback(() => recorder.current?.stop(), []);
  const drop = useCallback(() => setClip(null), []);

  return { recording, clip, problem, start, stop, drop };
}
