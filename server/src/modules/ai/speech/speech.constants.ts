/**
 * Duncit Speech Intelligence: the shared words. Free of imports, so models,
 * providers, the GraphQL layer and the tests read them without cycles.
 */

/** Where a transcription is. DIARIZING and ANALYZING are passed through only when asked for. */
export const SPEECH_STATUSES = ['QUEUED', 'PREPROCESSING', 'TRANSCRIBING', 'DIARIZING', 'ANALYZING', 'COMPLETED', 'FAILED', 'CANCELLED'] as const;
export type SpeechStatus = (typeof SPEECH_STATUSES)[number];

export const RUNNING_STATUSES: readonly SpeechStatus[] = ['PREPROCESSING', 'TRANSCRIBING', 'DIARIZING', 'ANALYZING'];
export const ACTIVE_STATUSES: readonly SpeechStatus[] = ['QUEUED', ...RUNNING_STATUSES];
export const FINISHED_STATUSES: readonly SpeechStatus[] = ['COMPLETED', 'FAILED', 'CANCELLED'];

/** Who turns the sound into words. LOCAL_WHISPER is ours and costs nothing per minute. */
export const SPEECH_PROVIDERS = ['LOCAL_WHISPER', 'SARVAM', 'OPENAI'] as const;
export type SpeechProviderKey = (typeof SPEECH_PROVIDERS)[number];
export const EXTERNAL_PROVIDERS: readonly SpeechProviderKey[] = ['SARVAM', 'OPENAI'];

export const WHISPER_MODELS = ['tiny', 'base', 'small', 'medium', 'large-v3', 'turbo'] as const;
export type WhisperModelName = (typeof WHISPER_MODELS)[number];

export const SPEECH_TASKS = ['TRANSCRIBE', 'TRANSLATE'] as const;
export type SpeechTask = (typeof SPEECH_TASKS)[number];

/** A person is waiting for INTERACTIVE; a recording can wait for its turn. */
export const SPEECH_LANES = ['BATCH', 'INTERACTIVE'] as const;
export type SpeechLane = (typeof SPEECH_LANES)[number];

export const SPEECH_PRIORITIES = { HIGH: 0, NORMAL: 5, LOW: 9 } as const;
export type SpeechPriority = keyof typeof SPEECH_PRIORITIES;

/**
 * AUTO lets the engine work it out once for the whole recording; HINGLISH is
 * Hindi and English mixed, written as people type it; MIXED works the language
 * out phrase by phrase, for a call where people switch between languages
 * (each Hindi stretch is written the Hinglish way).
 */
export const AUTO_LANGUAGE = 'auto';
export const HINGLISH = 'hinglish';
export const MIXED_LANGUAGE = 'mixed';

export const SUBTITLE_FORMATS = ['SRT', 'VTT'] as const;
export const EXPORT_FORMATS = ['TXT', 'TIMESTAMPED', 'WORDS', 'JSON', ...SUBTITLE_FORMATS] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** Where the sound is. Never a free address: each kind names something this server already holds or trusts. */
export const MEDIA_REF_KINDS = ['UPLOAD', 'MEDIA_URL', 'TWILIO', 'INTEL', 'DRIVE', 'OPENWA', 'PRIVATE_FILE'] as const;
export type MediaRefKind = (typeof MEDIA_REF_KINDS)[number];

/** Why a job failed, as the portal and an AI client read it. */
export const SPEECH_ERROR_CODES = [
  'NO_PROVIDER',
  'INTEGRATION_OFF',
  'MEDIA_UNAVAILABLE',
  'FILE_TOO_LARGE',
  'DURATION_LIMIT',
  'UNSUPPORTED_MEDIA',
  'NOTHING_HEARD',
  'PROVIDER_UNAVAILABLE',
  'PROVIDER_REJECTED',
  'TIMED_OUT',
  'QUEUE_FULL',
  'INTERNAL',
] as const;
export type SpeechErrorCode = (typeof SPEECH_ERROR_CODES)[number];

/** Failures another attempt may cure. The rest would fail the same way every time. */
export const RETRYABLE_CODES: ReadonlySet<SpeechErrorCode> = new Set<SpeechErrorCode>(['MEDIA_UNAVAILABLE', 'PROVIDER_UNAVAILABLE', 'TIMED_OUT', 'QUEUE_FULL', 'INTERNAL']);

/** Who runs the service. Reading a transcript is decided per integration, never by this list alone. */
export const SPEECH_ADMIN_ROLES: readonly string[] = ['SUPER_ADMIN', 'TECH_MANAGER'];
/** Who sees what it is used for and what it saves (the AI portal's page). */
export const SPEECH_USAGE_ROLES: readonly string[] = [...SPEECH_ADMIN_ROLES, 'AI_MANAGER'];

/** Ceilings no setting can raise. */
export const SPEECH_LIMITS = {
  maxFileMb: 1024,
  maxDurationMinutes: 600,
  maxBatch: 50,
  maxPromptChars: 500,
  maxEditSegments: 5000,
  maxSegmentChars: 4000,
  interactiveMaxBytes: 25 * 1024 * 1024,
} as const;

/** The folder the Studio's own uploads are kept in, private. */
export const STUDIO_FOLDER = '/speech/studio';
