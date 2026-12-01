import { gql, type TypedDocumentNode } from '@apollo/client';
import type {
  Mutation,
  Query,
  SpeechJob,
  SpeechSettings,
  WhisperBenchmark,
  WhisperConnectionTest,
  WhisperHealth,
  WhisperMetrics,
  WhisperModel,
} from '@duncit/gql-types';

export type JobRow = SpeechJob;
export type HealthView = WhisperHealth;
export type MetricsView = WhisperMetrics;
export type ModelView = WhisperModel;
export type SettingsView = SpeechSettings;
export type IntegrationView = SpeechSettings['integrations'][number];
export type ResultView = NonNullable<Query['getTranscript']>;
export type TranscriptView = NonNullable<ResultView['transcript']>;
export type AnalysisView = NonNullable<ResultView['analysis']>;
export type UsageView = Query['speechUsage'];

const JOB_FIELDS = gql`
  fragment SpeechJobFields on SpeechJob {
    id integration integration_label portal source_id file_name requested_by_name status progress task language
    detected_language provider model duration_ms attempts from_cache transcript_id error_code error_message created_at completed_at
  }
`;

const ANALYSIS_FIELDS = gql`
  fragment SpeechAnalysisFields on ConversationAnalysis {
    transcript_id status error model outdated summary key_points unresolved_questions objections requirements outcome commitments next_communication score coverage
    questions { question answer at_ms }
    action_items { text owner due at_ms }
    suggestions { at_ms original issue explanation improved severity confidence }
    criteria { key label weight score reason unavailable override }
    metrics {
      speech_ms silence_ms words_per_minute interruptions
      long_pauses { at_ms ms }
      filler_words { text count }
      repeated_phrases { text count }
    }
  }
`;

const TRANSCRIPT_FIELDS = gql`
  fragment SpeechTranscriptFields on SpeechTranscript {
    id provider model language timed diarization redacted edited edited_by_name revision text
    segments { start_ms end_ms text speaker }
    speaker_names { speaker name }
  }
`;

export const WHISPER_HEALTH: TypedDocumentNode<Pick<Query, 'whisperHealth'>> = gql`
  query WhisperHealth {
    whisperHealth {
      problem message enabled version not_ready_reason active_model loaded_model diarization queue_length running deferred uptime_seconds using_bootstrap_key device compute_type
    }
  }
`;

export const SPEECH_USAGE: TypedDocumentNode<Pick<Query, 'speechUsage'>, { days: number }> = gql`
  query SpeechUsage($days: Int) {
    speechUsage(days: $days) {
      days jobs completed failed from_cache queued running audio_minutes average_processing_ms real_time_factor paid_rate_usd paid_rate_model cost_avoided_usd
      by_integration { key label total failed audio_minutes }
      by_provider { key total failed audio_minutes }
    }
  }
`;

export const WHISPER_METRICS: TypedDocumentNode<Pick<Query, 'whisperMetrics'>> = gql`
  query WhisperMetrics {
    whisperMetrics {
      cpu_percent cpu_count memory_percent memory_available_mb process_memory_mb disk_free_mb disk_percent
      gpus { name utilization memory_used_mb memory_total_mb }
      completed failed real_time_factor average_queue_ms deferred uptime_seconds
      events { at reason }
    }
  }
`;

export const WHISPER_MODELS: TypedDocumentNode<Pick<Query, 'whisperModels'>> = gql`
  query WhisperModels {
    whisperModels { name installed downloading disk_mb download_mb ram_mb gpu_mb can_translate active loaded error }
  }
`;

const SETTINGS_FIELDS = gql`
  fragment SpeechSettingsFields on SpeechSettings {
    revision provider_priority vocabulary candidate_languages transcript_retention_days job_retention_days redact_sensitive
    engine { beam_size chunk_minutes denoise cpu_pause_percent memory_pause_percent idle_unload_minutes }
    criteria { key label guidance weight needs_speakers }
    integrations { key portal label description enabled provider allow_external analyze legacy_provider ephemeral read_roles }
    external_fallback_enabled fallback_provider max_file_mb max_duration_minutes max_queue max_retries
  }
`;

export const SPEECH_SETTINGS: TypedDocumentNode<Pick<Query, 'speechSettings'>> = gql`
  query SpeechSettings { speechSettings { ...SpeechSettingsFields } }
  ${SETTINGS_FIELDS}
`;

export const SPEECH_AVAILABILITY: TypedDocumentNode<Pick<Query, 'speechAvailability'>> = gql`
  query SpeechAvailability { speechAvailability(integration: "speech_studio") { available max_file_mb max_duration_minutes } }
`;

export const SPEECH_JOBS = gql`
  query SpeechJobs($query: TableQueryInput) {
    listTranscriptionJobs(query: $query) { rows { ...SpeechJobFields } total page page_size }
  }
  ${JOB_FIELDS}
`;

export const GET_TRANSCRIPT: TypedDocumentNode<Pick<Query, 'getTranscript'>, { job_id: string }> = gql`
  query GetTranscript($job_id: ID!) {
    getTranscript(job_id: $job_id) {
      media_url
      job { ...SpeechJobFields }
      transcript { ...SpeechTranscriptFields }
      analysis { ...SpeechAnalysisFields }
    }
  }
  ${JOB_FIELDS}
  ${TRANSCRIPT_FIELDS}
  ${ANALYSIS_FIELDS}
`;

export const EXPORT_TRANSCRIPT: TypedDocumentNode<Pick<Query, 'exportTranscript'>, { transcript_id: string; format: string }> = gql`
  query ExportTranscript($transcript_id: ID!, $format: TranscriptFormat!) {
    exportTranscript(transcript_id: $transcript_id, format: $format) { file_name mime_type content }
  }
`;

export const CREATE_RECORDING_UPLOAD: TypedDocumentNode<Pick<Mutation, 'createRecordingUpload'>, { file_name: string; mime_type: string | null }> = gql`
  mutation CreateRecordingUpload($file_name: String!, $mime_type: String) {
    createRecordingUpload(file_name: $file_name, mime_type: $mime_type) { upload_id upload_url }
  }
`;

export const TRANSCRIBE_AUDIO: TypedDocumentNode<Pick<Mutation, 'transcribeAudio'>> = gql`
  mutation TranscribeAudio($input: TranscribeFileInput!) { transcribeAudio(input: $input) { ...SpeechJobFields } }
  ${JOB_FIELDS}
`;
export const TRANSCRIBE_VIDEO: TypedDocumentNode<Pick<Mutation, 'transcribeVideo'>> = gql`
  mutation TranscribeVideo($input: TranscribeFileInput!) { transcribeVideo(input: $input) { ...SpeechJobFields } }
  ${JOB_FIELDS}
`;
export const UPDATE_TRANSCRIPT = gql`
  mutation UpdateTranscript($transcript_id: ID!, $input: UpdateTranscriptInput!) { updateTranscript(transcript_id: $transcript_id, input: $input) { ...SpeechTranscriptFields } }
  ${TRANSCRIPT_FIELDS}
`;
export const DELETE_TRANSCRIPT = gql`
  mutation DeleteTranscript($transcript_id: ID!) { deleteTranscript(transcript_id: $transcript_id) }
`;
export const ANALYZE_CONVERSATION = gql`
  mutation AnalyzeConversation($transcript_id: ID!) { analyzeConversation(transcript_id: $transcript_id) { ...SpeechAnalysisFields } }
  ${ANALYSIS_FIELDS}
`;
export const CANCEL_TRANSCRIPTION = gql`
  mutation CancelTranscription($job_id: ID!) { cancelTranscription(job_id: $job_id) { ...SpeechJobFields } }
  ${JOB_FIELDS}
`;
export const RETRY_TRANSCRIPTION = gql`
  mutation RetryTranscription($job_id: ID!) { retryTranscription(job_id: $job_id) { ...SpeechJobFields } }
  ${JOB_FIELDS}
`;
export const DOWNLOAD_MODEL = gql`
  mutation DownloadWhisperModel($name: String!) { downloadWhisperModel(name: $name) }
`;
export const ACTIVATE_MODEL = gql`
  mutation ActivateWhisperModel($name: String!) { activateWhisperModel(name: $name) }
`;
export const REMOVE_MODEL = gql`
  mutation RemoveWhisperModel($name: String!) { removeWhisperModel(name: $name) }
`;
export const BENCHMARK_MODEL: TypedDocumentNode<{ benchmarkWhisperModel: WhisperBenchmark }, { name: string; file_id: string }> = gql`
  mutation BenchmarkWhisperModel($name: String!, $file_id: ID!) {
    benchmarkWhisperModel(name: $name, file_id: $file_id) { model audio_ms run_ms real_time_factor memory_mb }
  }
`;
export const TEST_CONNECTION: TypedDocumentNode<{ whisperTestConnection: WhisperConnectionTest }> = gql`
  mutation WhisperTestConnection { whisperTestConnection { ok message latency_ms } }
`;
export const ROTATE_KEY = gql`
  mutation RotateWhisperKey { rotateWhisperKey }
`;
export const UPDATE_SETTINGS = gql`
  mutation UpdateSpeechSettings($input: SpeechSettingsInput!, $revision: Int!) { updateSpeechSettings(input: $input, revision: $revision) { ...SpeechSettingsFields } }
  ${SETTINGS_FIELDS}
`;
export const UPDATE_INTEGRATION = gql`
  mutation UpdateSpeechIntegration($key: String!, $input: SpeechIntegrationInput!, $revision: Int!) { updateSpeechIntegration(key: $key, input: $input, revision: $revision) { ...SpeechSettingsFields } }
  ${SETTINGS_FIELDS}
`;
