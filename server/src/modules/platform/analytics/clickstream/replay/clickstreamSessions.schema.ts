/** Clickstream & Behaviour › Sessions & Recordings, and the App & Web Simulator bridge. */
export const clickstreamSessionTypeDefs = /* GraphQL */ `
  type ClickstreamSessionRow {
    session_id: String!
    user_id: ID
    platform: String!
    app_version: String!
    device_type: String!
    started_at: String!
    ended_at: String!
    duration_ms: Int!
    events: Int!
    screen_views: Int!
    errors: Int!
    frustrations: Int!
    entry_screen: String!
    exit_screen: String!
    has_replay: Boolean!
    has_recording: Boolean!
  }

  type ClickstreamSessionPage {
    period: ClickstreamPeriod!
    page: Int!
    page_size: Int!
    total: Int!
    sessions: [ClickstreamSessionRow!]!
  }

  type ClickstreamSessionMetadata {
    device_model: String!
    browser: String!
    os_version: String!
    viewport: String!
    network_type: String!
  }

  type ClickstreamGapRange {
    from: Int!
    to: Int!
  }

  type ClickstreamTimelineEvent {
    id: ID!
    event_name: String!
    category: String!
    occurred_at: String!
    screen_name: String!
    component_id: String!
    component_type: String!
    label: String!
    duration_ms: Int
    x: Float
    y: Float
    scroll_depth: Float
    entity_type: String
    entity_id: String
    action_status: String
    error_code: String
    sequence: Int
    "ERROR, NETWORK, PERFORMANCE or FRUSTRATION — what the player marks on its timeline."
    marker: String
  }

  type ClickstreamSessionTimeline {
    session: ClickstreamSessionRow!
    metadata: ClickstreamSessionMetadata!
    truncated: Boolean!
    "Events the device numbered that never arrived (or were dropped)."
    sequence_gaps: Int!
    gap_ranges: [ClickstreamGapRange!]!
    events: [ClickstreamTimelineEvent!]!
  }

  type ClickstreamReplayChunk {
    seq: Int!
    "DOM (mWeb), UI_STATE or SNAPSHOT (apps)."
    kind: String!
    screen: String!
    started_at: String!
    ended_at: String!
    event_count: Int!
    bytes: Int!
    "Ten-minute link to the gzipped chunk."
    url: String!
    expires_at: String!
  }

  type ClickstreamSessionReplay {
    session: ClickstreamSessionRow!
    metadata: ClickstreamSessionMetadata!
    truncated: Boolean!
    sequence_gaps: Int!
    gap_ranges: [ClickstreamGapRange!]!
    events: [ClickstreamTimelineEvent!]!
    replay_kind: String
    "DOM_RECONSTRUCTION, WIREFRAME or EVENTS_ONLY — never pixel-perfect."
    fidelity: String!
    "Share of the session's time the chunks cover, 0 to 1."
    completeness: Float!
    missing_chunks: Int!
    chunks: [ClickstreamReplayChunk!]!
  }

  type ClickstreamRecordingRow {
    id: ID!
    session_id: String!
    user_id: ID
    platform: String!
    screen: String!
    started_at: String!
    ended_at: String!
    frames: Int!
    bytes: Int!
    fps: Int!
    status: String!
    stop_reason: String!
    trigger: String!
  }

  type ClickstreamRecordingPage {
    page: Int!
    page_size: Int!
    total: Int!
    recordings: [ClickstreamRecordingRow!]!
  }

  type ClickstreamRecordingFile {
    seq: Int!
    frames: Int!
    bytes: Int!
    from_ms: Int!
    to_ms: Int!
    url: String!
    expires_at: String!
  }

  type ClickstreamRecording {
    id: ID!
    session_id: String!
    platform: String!
    screen: String!
    fps: Int!
    width: Int!
    height: Int!
    started_at: String!
    ended_at: String!
    frames: Int!
    bytes: Int!
    status: String!
    stop_reason: String!
    files: [ClickstreamRecordingFile!]!
  }

  type ClickstreamSimulatorScenario {
    scenario_id: ID!
    "Opens the scenario in Tech › App Web Simulator."
    link: String!
    application_key: String!
    steps: Int!
    "Share of recorded interactions replayed faithfully, 0 to 1."
    accuracy: Float!
    "What could not be reconstructed, and why."
    gaps: [String!]!
    "Set when the scenario was also started (compare)."
    run_id: ID
  }

  type ClickstreamTestCase {
    name: String!
    application_key: String!
    accuracy: Float!
    gaps: [String!]!
    steps_json: String!
    "A Cypress draft to review — never a test that passes as is."
    cypress: String!
    reproduction_steps: [String!]!
  }

  type ClickstreamSimulatorStatus {
    reconstruction_enabled: Boolean!
    test_generation_enabled: Boolean!
    emergency_stop: Boolean!
    sessions_in_use: Int!
    max_sessions: Int!
    environment: String!
  }

  extend type Query {
    listClickstreamSessions(filter: ClickstreamFilterInput, has_replay: Boolean, has_recording: Boolean, has_errors: Boolean, has_frustration: Boolean, page: Int, page_size: Int): ClickstreamSessionPage!
    "A session's metadata and ordered events with markers. Audited."
    getClickstreamSession(session_id: String!, reason: String): ClickstreamSessionTimeline!
    getClickstreamSessionTimeline(session_id: String!, reason: String): ClickstreamSessionTimeline!
    "The replay: chunk links in order, completeness and gaps. Needs View Session Replays; audited."
    getClickstreamSessionReplay(session_id: String!, reason: String!): ClickstreamSessionReplay!
    "Needs View Screen Recordings (a person only)."
    listClickstreamRecordings(filter: ClickstreamFilterInput, page: Int, page_size: Int): ClickstreamRecordingPage!
    "Frame links of one recording. A person only; audited."
    getClickstreamRecording(id: ID!, reason: String!): ClickstreamRecording!
    getClickstreamSimulatorStatus: ClickstreamSimulatorStatus!
    "Reproduction steps and a Cypress draft from a session. Needs Automated Test Generation."
    generateClickstreamTestCase(session_id: String!): ClickstreamTestCase!
    "A sanitized JSON report of the session (no content, no links). Needs Data Export."
    exportClickstreamSessionReport(session_id: String!, reason: String!): String!
  }

  extend type Mutation {
    "Makes a STAGING draft scenario in the simulator from the session (test account, never the member's). Needs Simulator Reconstruction."
    replicateClickstreamSession(session_id: String!): ClickstreamSimulatorScenario!
    "The same, up to one event."
    replayClickstreamEvent(session_id: String!, event_id: ID!): ClickstreamSimulatorScenario!
    "A STAGING scenario of the steps leading to the session's last error, expecting it not to happen."
    reproduceClickstreamError(session_id: String!): ClickstreamSimulatorScenario!
    "Replicates the session and runs it now, to compare the recorded journey with today's app."
    compareClickstreamSession(session_id: String!): ClickstreamSimulatorScenario!
  }
`;
