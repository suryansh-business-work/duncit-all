export const whisperTypeDefs = /* GraphQL */ `
  "The speech-to-text container, as it answers now. No key is ever part of it."
  type WhisperHealth {
    "DISABLED, NO_ADDRESS, NO_KEY, UNREACHABLE, NOT_READY, or empty when it is working."
    problem: String!
    message: String!
    enabled: Boolean!
    address: String!
    version: String!
    "Empty when ready; otherwise MODEL_NOT_INSTALLED or NO_KEY."
    not_ready_reason: String!
    active_model: String!
    loaded_model: String
    "AVAILABLE, NOT_INSTALLED or NO_TOKEN."
    diarization: String!
    queue_length: Int!
    running: Int!
    "CPU or MEMORY while recordings wait for the machine."
    deferred: String!
    uptime_seconds: Float!
    "The internal key is still the one the deploy made, not one kept in the Tech portal."
    using_bootstrap_key: Boolean!
    device: String!
    compute_type: String!
    cpu_threads: Int
  }

  type WhisperGpu {
    name: String!
    utilization: Float!
    memory_used_mb: Float!
    memory_total_mb: Float!
  }

  type WhisperEvent {
    at: String!
    "CPU or MEMORY."
    reason: String!
  }

  type WhisperMetrics {
    cpu_percent: Float!
    cpu_count: Int!
    memory_percent: Float!
    memory_available_mb: Float!
    "What the container itself holds, models included."
    process_memory_mb: Float!
    disk_free_mb: Float!
    disk_percent: Float!
    gpus: [WhisperGpu!]!
    completed: Int!
    failed: Int!
    cancelled: Int!
    audio_minutes: Float!
    real_time_factor: Float
    average_queue_ms: Float!
    average_processing_ms: Float!
    queue_length: Int!
    interactive_queue_length: Int!
    running: Int!
    deferred: String!
    "Times recordings had to wait because the machine was busy, oldest first."
    events: [WhisperEvent!]!
    uptime_seconds: Float!
  }

  type WhisperModel {
    name: String!
    installed: Boolean!
    downloading: Boolean!
    disk_mb: Float!
    download_mb: Float!
    "Memory it takes on a processor, about."
    ram_mb: Float!
    gpu_mb: Float!
    can_translate: Boolean!
    active: Boolean!
    loaded: Boolean!
    error: String!
  }

  type WhisperBenchmark {
    model: String!
    audio_ms: Float!
    load_ms: Float!
    run_ms: Float!
    "Below 1 is faster than real time."
    real_time_factor: Float!
    memory_mb: Float!
    text: String!
  }

  type WhisperConnectionTest {
    ok: Boolean!
    message: String!
    latency_ms: Int
  }

  type SpeechCriterion {
    key: String!
    label: String!
    guidance: String!
    weight: Int!
    needs_speakers: Boolean!
  }

  type SpeechEngineSettings {
    beam_size: Int!
    chunk_minutes: Int!
    denoise: Boolean!
    cpu_pause_percent: Int!
    memory_pause_percent: Int!
    idle_unload_minutes: Int!
  }

  "One feature that can transcribe, and how it is set."
  type SpeechIntegration {
    key: String!
    portal: String!
    label: String!
    description: String!
    enabled: Boolean!
    default_enabled: Boolean!
    "LOCAL_WHISPER, SARVAM, OPENAI or AUTO."
    provider: String!
    allow_external: Boolean!
    analyze: Boolean!
    "The provider it used before, kept while the local engine is off."
    legacy_provider: SpeechProvider
    "The words are kept by the feature, never here."
    ephemeral: Boolean!
    "Roles that read its transcripts without having asked for them."
    read_roles: [String!]!
  }

  type SpeechSettings {
    revision: Int!
    provider_priority: [SpeechProvider!]!
    vocabulary: String!
    candidate_languages: [String!]!
    transcript_retention_days: Int!
    job_retention_days: Int!
    redact_sensitive: Boolean!
    engine: SpeechEngineSettings!
    criteria: [SpeechCriterion!]!
    integrations: [SpeechIntegration!]!
    "Set in Environment Variables; shown here."
    external_fallback_enabled: Boolean!
    fallback_provider: SpeechProvider
    max_file_mb: Int!
    max_duration_minutes: Int!
    max_queue: Int!
    max_retries: Int!
    default_language: String!
  }

  input SpeechCriterionInput {
    key: String!
    label: String!
    guidance: String!
    weight: Int!
    needs_speakers: Boolean!
  }

  input SpeechEngineSettingsInput {
    beam_size: Int!
    chunk_minutes: Int!
    denoise: Boolean!
    cpu_pause_percent: Int!
    memory_pause_percent: Int!
    idle_unload_minutes: Int!
  }

  input SpeechSettingsInput {
    provider_priority: [SpeechProvider!]!
    vocabulary: String!
    candidate_languages: [String!]!
    transcript_retention_days: Int!
    job_retention_days: Int!
    redact_sensitive: Boolean!
    engine: SpeechEngineSettingsInput!
    "The weights must add up to 100."
    criteria: [SpeechCriterionInput!]!
  }

  input SpeechIntegrationInput {
    enabled: Boolean!
    "LOCAL_WHISPER, SARVAM, OPENAI or AUTO."
    provider: String!
    "May its recordings leave Duncit when the local engine fails? Only counts while external fallback is on."
    allow_external: Boolean!
    analyze: Boolean!
  }

  extend type Query {
    whisperHealth: WhisperHealth!
    whisperMetrics: WhisperMetrics!
    whisperModels: [WhisperModel!]!
    speechSettings: SpeechSettings!
  }

  extend type Mutation {
    "Ask the saved configuration's address and key whether they work."
    whisperTestConnection: WhisperConnectionTest!
    downloadWhisperModel(name: String!): Boolean!
    "Run on this model from now on. It has to be downloaded first."
    activateWhisperModel(name: String!): Boolean!
    "Delete a downloaded model that is not the active one."
    removeWhisperModel(name: String!): Boolean!
    "Time one downloaded model on one uploaded recording."
    benchmarkWhisperModel(name: String!, file_id: ID!, language: String): WhisperBenchmark!
    "Replace the internal key with a new random one, here and in the container."
    rotateWhisperKey: Boolean!
    updateSpeechSettings(input: SpeechSettingsInput!, revision: Int!): SpeechSettings!
    updateSpeechIntegration(key: String!, input: SpeechIntegrationInput!, revision: Int!): SpeechSettings!
  }
`;
