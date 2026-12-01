import gql from 'graphql-tag';

/**
 * Duncit Intel (intel.duncit.com). Every field needs an Intel role
 * (INTEL_USER, INTEL_MANAGER or SUPER_ADMIN); settings, connectors, sync and
 * approvals need INTEL_MANAGER; access and security settings need SUPER_ADMIN.
 * Conversations, messages and private files are scoped to the caller — someone
 * else's answer NOT_FOUND. Answers stream over the socket (`intel:*` events).
 *
 * Settings sections and connector options are kind-specific, so they travel as
 * JSON strings validated by Zod on the server (and by the console's forms).
 */
export const intelTypeDefs = gql`
  type IntelMe {
    user_id: ID!
    level: String!
    can_admin: Boolean!
    can_super: Boolean!
    environments: [String!]!
    sources: [String!]!
    can_request_writes: Boolean!
  }

  type IntelModelOption {
    id: String!
    label: String!
    enabled: Boolean!
    is_default: Boolean!
    "Live price, efforts and warnings. Null for a model outside the OpenAI catalogue."
    details: OpenAiModel
  }

  type IntelSourceCard {
    source: String!
    state: String!
    connectors: Int!
    indexed: Int!
    last_sync_at: String
    detail: String!
  }

  type IntelBootstrap {
    me: IntelMe!
    app_title: String!
    description: String!
    default_environment: String!
    default_model: String!
    models: [IntelModelOption!]!
    "The model Deep think switches a chat to; null when none is on offer."
    deep_think_model: String
    sources: [IntelSourceCard!]!
    pending_approvals: Int!
    "Media Manager limits from Settings › Media & Uploads."
    upload_max_mb: Int!
    upload_types: [String!]!
  }

  type IntelConversation {
    id: ID!
    title: String!
    pinned: Boolean!
    archived: Boolean!
    model: String!
    "Reasoning effort; empty is the model's own setting."
    effort: String!
    environment: String!
    sources: [String!]!
    message_count: Int!
    last_message_at: String!
    created_at: String!
    updated_at: String!
  }

  type IntelConversationPage {
    total: Int!
    rows: [IntelConversation!]!
  }

  type IntelConversationCounts {
    recent: Int!
    pinned: Int!
    archived: Int!
    all: Int!
  }

  type IntelCitation {
    ref: String!
    title: String!
    url: String!
    source: String!
    environment: String!
    snippet: String!
    page: Int
    line_start: Int
    line_end: Int
  }

  type IntelToolCall {
    name: String!
    title: String!
    status: String!
    summary: String!
  }

  type IntelMessage {
    id: ID!
    conversation_id: ID!
    role: String!
    content: String!
    status: String!
    citations: [IntelCitation!]!
    tool_calls: [IntelToolCall!]!
    approval_ids: [String!]!
    model: String!
    error_code: String
    error_message: String
    edited: Boolean!
    "Images and PDFs attached to a question."
    attachments: [IntelMessageAttachment!]!
    created_at: String!
  }

  type IntelMessageAttachment {
    id: ID!
    name: String!
    mime: String!
  }

  type IntelSendResult {
    conversation_id: ID!
    user_message_id: ID!
    assistant_message_id: ID!
  }

  input IntelSendInput {
    "Continue this chat of the person's own. Left out, a new one starts."
    conversation_id: ID
    "The question. Not needed with regenerate."
    message: String
    "A model id from intelBootstrap.models. Left out, the console's default answers; deep_think_model is for hard questions."
    model: String
    "One of that model's own details.efforts, or empty for its own setting. A higher effort costs more per answer."
    effort: String
    "STAGING, PRODUCTION or BOTH, within intelBootstrap.me.environments."
    environment: String
    "Only these sources, from intelBootstrap.me.sources. Empty uses all of them."
    sources: [String!]
    "Edit this earlier question to message and answer again from there."
    edit_message_id: ID
    "Answer the last question again."
    regenerate: Boolean
    "Up to five images or PDFs from the asker's Media library (uploaded first)."
    attachment_ids: [ID!]
  }

  input IntelConversationPatch {
    title: String
    pinned: Boolean
    archived: Boolean
    "A model id from intelBootstrap.models."
    model: String
    "One of that model's own details.efforts, or empty for its own setting."
    effort: String
    "STAGING, PRODUCTION or BOTH, within intelBootstrap.me.environments."
    environment: String
    "Only these sources, from intelBootstrap.me.sources. Empty uses all of them."
    sources: [String!]
  }

  type IntelSettingsPayload {
    revision: Int!
    json: String!
  }

  type IntelEntryOption {
    id: ID!
    name: String!
    description: String!
    is_default: Boolean!
    last_test_ok: Boolean
    "The one environment a built-in source serves (this server's database or MCP); null for a Tech portal entry."
    environment: String
    "This server's own database or MCP — no Tech portal entry behind it."
    builtin: Boolean!
  }

  "A repository the GitHub entry's token can read."
  type IntelGithubRepo {
    owner: String!
    name: String!
    default_branch: String!
  }

  "A Gmail mailbox connected with Google (read-only) and the connector that indexes it."
  type IntelGmailAccount {
    id: ID!
    email: String!
    connected_at: String
    updated_at: String
    connector_id: ID
  }

  type IntelTool {
    name: String!
    description: String!
    class: String!
    override: String
    effective: String!
    input_schema: String!
  }

  type IntelConnector {
    id: ID!
    kind: String!
    name: String!
    environment: String!
    env_entry_id: ID!
    env_entry_name: String!
    enabled: Boolean!
    config: String!
    tools: [IntelTool!]!
    status: String!
    sync_paused: Boolean!
    last_sync_at: String
    last_success_at: String
    last_error: String!
    indexed_count: Int!
    "Whether it syncs by itself: ON, PAUSED (this connector), PAUSED_ALL or OFF (Settings), DISABLED (switched off)."
    schedule: String!
    "When its next scheduled sync is due; null when none is."
    next_sync_at: String
    "What an admin still has to choose before anything can be read; empty when it is ready."
    setup_needed: String!
    created_at: String!
    updated_at: String!
  }

  input IntelConnectorInput {
    kind: String!
    name: String!
    environment: String!
    env_entry_id: ID!
    enabled: Boolean
    "Kind-specific options as JSON (collections, channels, repositories…). MONGODB: collection_mode AUTO reads every collection except the protected ones and excluded_collections; CUSTOM reads only collections. Protected collections (sign-in, secrets, payments, staff pay, identity, private messages) are refused in both, and AUTO needs access_mode READ_ONLY."
    config: String!
  }

  type IntelTestResult {
    ok: Boolean!
    message: String!
    details: [String!]!
  }

  "How big the database behind one database connector is, read live with that connector's own connection. The sizes are the same numbers Tech > Database > Info shows."
  type IntelDatabaseInfo {
    connector_id: ID!
    "The database's name on the server."
    database: String!
    "Sizes and counts; null when the server refused or could not be reached (error says why)."
    storage: TechDatabaseStorage
    "How many of its collections Intel may read through this connector."
    permitted: Int!
    "How many are protected: Intel never reads them, whatever the connector's settings."
    protected: Int!
    "Why there are no numbers; empty when there are."
    error: String!
    collected_at: String!
  }

  "One collection of a connected database, and whether Intel may read it."
  type IntelDatabaseCollection {
    name: String!
    documents: Float!
    dataBytes: Float!
    storageBytes: Float!
    indexBytes: Float!
    indexes: Int!
    avgDocumentBytes: Float!
    "Whether this connector lets Intel use the collection."
    permitted: Boolean!
    "Why it can never be read (SIGN_IN, SECRET, PAYMENT, STAFF, IDENTITY, PRIVATE or SYSTEM); null when it can."
    protected_reason: String
  }

  type IntelDatabaseCollectionTablePage {
    rows: [IntelDatabaseCollection!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One index of a collection."
  type IntelDatabaseIndex {
    name: String!
    "Each field with its direction or type (status: 1, created_at: -1), in the index's order."
    fields: [String!]!
    unique: Boolean!
    sparse: Boolean!
    "Covers only the documents matching a filter."
    partial: Boolean!
    "Seconds after which a document expires; null for an index that does not expire documents."
    ttl_seconds: Float
    size_bytes: Float!
  }

  type IntelSlackChannel {
    id: ID!
    name: String!
    is_private: Boolean!
  }

  type IntelSyncStats {
    seen: Int!
    indexed: Int!
    unchanged: Int!
    failed: Int!
    deleted: Int!
  }

  type IntelSyncRun {
    id: ID!
    connector_id: ID!
    connector_name: String!
    kind: String!
    mode: String!
    trigger: String!
    status: String!
    "How far the run got, 0 to 100."
    percent: Int!
    stats: IntelSyncStats!
    error: String!
    log: [String!]!
    started_at: String
    finished_at: String
    created_at: String!
  }

  "A sync that is waiting or running now, and how far it is."
  type IntelSyncProgress {
    run_id: ID!
    connector_id: ID!
    kind: String!
    "QUEUED or RUNNING."
    status: String!
    "0 to 99 while it runs; it only moves forward."
    percent: Int!
    "STARTING, READING or CLEANING."
    stage: String!
    "What it is reading now (admins only; empty for everyone else)."
    item: String!
    stats: IntelSyncStats!
    started_at: String
  }

  type IntelMedia {
    id: ID!
    owner_id: ID!
    name: String!
    folder: String!
    mime: String!
    size: Int!
    visibility: String!
    favorite: Boolean!
    archived: Boolean!
    deleted: Boolean!
    index_status: String!
    index_method: String!
    index_warning: String!
    page_count: Int!
    chunk_count: Int!
    indexed_at: String
    created_at: String!
    updated_at: String!
  }

  type IntelMediaPage {
    total: Int!
    rows: [IntelMedia!]!
  }

  input IntelMediaPatch {
    name: String
    folder: String
    visibility: String
    favorite: Boolean
  }

  type IntelApproval {
    id: ID!
    kind: String!
    status: String!
    requested_by: ID!
    conversation_id: String!
    connector_name: String!
    environment: String!
    database: String!
    collection: String!
    action: String!
    tool_class: String!
    request: String!
    preview: String!
    impact: String!
    reason: String!
    four_eyes: Boolean!
    decided_by: ID
    decided_at: String
    decision_note: String!
    result: String!
    error: String!
    expires_at: String!
    created_at: String!
  }

  type IntelAuditRow {
    id: ID!
    type: String!
    action: String!
    status: String!
    user_id: ID
    level: String!
    environment: String!
    target: String!
    detail: String!
    created_at: String!
    sealed: Boolean!
  }

  type IntelAuditPage {
    total: Int!
    rows: [IntelAuditRow!]!
  }

  type IntelIndexDocument {
    id: ID!
    source: String!
    connector_id: String!
    scope: String!
    title: String!
    url: String!
    version: Int!
    chunk_count: Int!
    status: String!
    error: String!
    indexed_at: String
  }

  type IntelIndexPage {
    total: Int!
    rows: [IntelIndexDocument!]!
  }

  type IntelIndexStat {
    source: String!
    scope: String!
    documents: Int!
    chunks: Int!
    failed: Int!
  }

  type IntelCollectionHealth {
    scope: String!
    name: String!
    exists: Boolean!
    status: String!
    points: Int!
    dimensions: Int
    dimension_mismatch: Boolean!
  }

  type IntelConnectorError {
    id: ID!
    name: String!
    kind: String!
    error: String!
  }

  type IntelHealth {
    qdrant_configured: Boolean!
    qdrant_reachable: Boolean!
    "Why the vector index is not reachable ('' when it is)."
    qdrant_error: String!
    collections: [IntelCollectionHealth!]!
    queue_configured: Boolean!
    openai_configured: Boolean!
    openai_entry_selected: Boolean!
    failed_runs_24h: Int!
    pending_approvals: Int!
    connector_errors: [IntelConnectorError!]!
  }

  type IntelUsageRow {
    key: String!
    calls: Int!
    tokens: Int!
    cost_usd: Float!
  }

  type IntelUsage {
    days: Int!
    total_calls: Int!
    total_tokens: Int!
    total_cost_usd: Float!
    by_task: [IntelUsageRow!]!
    by_model: [IntelUsageRow!]!
    by_day: [IntelUsageRow!]!
  }

  extend type Query {
    "What the signed-in person has in Duncit Intel: their level, environments and sources, the models they may pick with live price, efforts and warnings (details), the default model and the one for hard questions."
    intelBootstrap: IntelBootstrap!
    intelConversations(view: String, sort: String, search: String, page: Int, page_size: Int): IntelConversationPage!
    intelConversationCounts: IntelConversationCounts!
    intelConversation(id: ID!): IntelConversation!
    intelMessages(conversation_id: ID!): [IntelMessage!]!
    intelMedia(view: String, folder: String, search: String, page: Int, page_size: Int): IntelMediaPage!
    intelMediaFile(id: ID!): IntelMedia!
    intelMediaFolders: [String!]!
    intelApprovals(status: String, mine: Boolean, limit: Int): [IntelApproval!]!
    intelApproval(id: ID!): IntelApproval!

    "Duncit Intel's settings as JSON, by section, and their revision, which intelUpdateSettings takes."
    intelSettings: IntelSettingsPayload!
    intelEntryOptions(kind: String!): [IntelEntryOption!]!
    intelConnectors(kind: String): [IntelConnector!]!
    intelConnector(id: ID!): IntelConnector!
    "The collections of a database that may be allowed: protected ones are never listed."
    intelMongoCollections(entry_id: ID!, database: String): [String!]!
    "Size, documents, collections and indexes of the database behind one database connector (id from intelConnectors)."
    intelDatabaseInfo(id: ID!): IntelDatabaseInfo!
    "Every collection of that database with its documents, sizes and number of indexes, largest on disk first. Search by name, sort, filter and page with query."
    intelDatabaseCollectionsTable(id: ID!, query: TableQueryInput): IntelDatabaseCollectionTablePage!
    "The indexes of one collection of that database: fields, unique, sparse, partial, expiry and size."
    intelDatabaseIndexes(id: ID!, collection: String!): [IntelDatabaseIndex!]!
    intelSlackChannels(entry_id: ID!): [IntelSlackChannel!]!
    intelGithubBranches(entry_id: ID!, owner: String!, repo: String!): [String!]!
    intelGithubRepos(entry_id: ID!): [IntelGithubRepo!]!
    intelOpenAiModels: [String!]! @deprecated(reason: "Use openAiModelOptions(kind: CHAT): the models switched on in the Tech portal.")
    intelGmailAccounts: [IntelGmailAccount!]!
    "Every sync that is waiting or running now, in the sources and environments the person may use, with its percentage."
    intelSyncProgress: [IntelSyncProgress!]!
    intelSyncRuns(connector_id: ID, limit: Int): [IntelSyncRun!]!
    intelIndexDocuments(source: String, scope: String, status: String, search: String, page: Int, page_size: Int): IntelIndexPage!
    intelIndexStats: [IntelIndexStat!]!
    intelHealth: IntelHealth!
    intelAudit(type: String, status: String, search: String, page: Int, page_size: Int): IntelAuditPage!
    intelUsage(days: Int): IntelUsage!
  }

  extend type Mutation {
    intelSessionStart: Boolean!
    "Ask Duncit Intel a question. The answer streams to the console; read it with intelMessages."
    intelSend(input: IntelSendInput!): IntelSendResult!
    intelStop(message_id: ID!): Boolean!
    "Rename, pin or archive one of the person's own chats, or set the model, effort, environment and sources its next question uses. Only what is sent changes."
    intelUpdateConversation(id: ID!, patch: IntelConversationPatch!): IntelConversation!
    intelDeleteConversation(id: ID!): Boolean!

    intelUpdateMedia(id: ID!, patch: IntelMediaPatch!): IntelMedia!
    intelArchiveMedia(id: ID!, archived: Boolean!): IntelMedia!
    intelTrashMedia(id: ID!): IntelMedia!
    intelRestoreMedia(id: ID!): IntelMedia!
    intelPurgeMedia(id: ID!): Boolean!
    intelReindexMedia(id: ID!): IntelMedia!
    intelCreateFolder(path: String!): String!

    intelDecideApproval(id: ID!, approve: Boolean!, note: String): IntelApproval!

    "Replace one section of Duncit Intel's settings. Read intelSettings first and send back the whole section, changed. models: [] offers every chat model switched on in the Tech portal with its default; media.vision_model empty follows the default for reading images."
    intelUpdateSettings(
      "general, models, chat, openai, embeddings, media, sync, access or security."
      section: String!
      "The section as JSON."
      value: String!
      "The revision intelSettings returned; a save over somebody else's newer one is refused."
      revision: Int!
    ): IntelSettingsPayload!
    intelCreateConnector(input: IntelConnectorInput!): IntelConnector!
    intelUpdateConnector(id: ID!, input: IntelConnectorInput!): IntelConnector!
    intelDeleteConnector(id: ID!): Boolean!
    intelSetConnectorEnabled(id: ID!, enabled: Boolean!): IntelConnector!
    intelSetConnectorPaused(id: ID!, paused: Boolean!): IntelConnector!
    intelTestConnector(id: ID!): IntelTestResult!
    intelSyncConnector(id: ID!, full: Boolean): ID!
    intelDiscoverTools(id: ID!): IntelConnector!
    intelSetToolClass(id: ID!, tool: String!, class: String): IntelConnector!
    intelRebuildIndex(scope: String): Int!
    intelGmailConnectUrl: String!
    intelDisconnectGmail(id: ID!): Boolean!
  }
`;
