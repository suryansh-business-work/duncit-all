import type { MediaRefKind, SpeechErrorCode, SpeechLane, SpeechProviderKey, SpeechTask } from './speech.constants';

/** One word with its place in the recording. */
export interface TranscriptWord {
  start_ms: number;
  end_ms: number;
  text: string;
  confidence: number | null;
}

/** One line of a transcript. `speaker` is set only when somebody was told apart by diarization or by the call itself. */
export interface TranscriptSegment {
  start_ms: number;
  end_ms: number;
  text: string;
  speaker: string | null;
  confidence: number | null;
  words: TranscriptWord[];
}

/** What a provider heard. */
export interface ProviderTranscript {
  text: string;
  segments: TranscriptSegment[];
  /** The language it worked out, as a code; '' when it did not say. */
  language: string;
  language_probability: number | null;
  duration_ms: number;
  model: string;
  /** False when the provider gave lines without times: nothing may be placed on a timeline from them. */
  timed: boolean;
  /** DONE, or why speakers were not told apart; '' when it was not asked for. */
  diarization: string;
}

/** What is asked of a provider. */
export interface TranscribeRequest {
  /** The recording on this server's disk. The caller removes it. */
  filePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  language: string;
  task: SpeechTask;
  lane: SpeechLane;
  /** '' runs the provider's own default. */
  model: string;
  wordTimestamps: boolean;
  diarize: boolean;
  denoise: boolean;
  prompt: string;
  /** Names the attempt, so a request sent twice is one piece of work. */
  clientJobId: string;
}

export type ProviderStage = 'PREPROCESSING' | 'TRANSCRIBING' | 'DIARIZING';

/** How a provider reports back while it works, and hears that the work is no longer wanted. */
export interface ProviderHooks {
  onProgress?: (stage: ProviderStage, percent: number) => Promise<void> | void;
  isCancelled?: () => Promise<boolean> | boolean;
}

/** Why a provider could not do it. `SpeechFailure` carries the code the job keeps. */
export class SpeechFailure extends Error {
  constructor(
    readonly code: SpeechErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'SpeechFailure';
  }
}

/** Raised when the person who asked for it cancelled the work. */
export class SpeechCancelled extends Error {
  constructor() {
    super('The transcription was cancelled.');
    this.name = 'SpeechCancelled';
  }
}

export interface SpeechProvider {
  key: SpeechProviderKey;
  label: string;
  /** Sends the recording outside Duncit. */
  external: boolean;
  /** Why it cannot be used right now; '' when it can. */
  unavailableReason(): Promise<string>;
  transcribe(request: TranscribeRequest, hooks?: ProviderHooks): Promise<ProviderTranscript>;
}

/** A reference to a recording, opened by the loader of its kind. */
export interface SpeechMediaRef {
  kind: MediaRefKind;
  /** The upload's id, the trusted address, the Drive or Intel file id. */
  value: string;
}

export interface LoadedMedia {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

/** Puts a recording on disk at `destPath`, refusing anything over `maxBytes`. */
export type MediaLoader = (value: string, destPath: string, maxBytes: number) => Promise<LoadedMedia>;
