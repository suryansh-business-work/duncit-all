import gql from 'graphql-tag';

/**
 * Ask Duncit in the AI portal. Reads and operator edits (model settings,
 * knowledge base, feedback review) need AI_MANAGER or SUPER_ADMIN; the AI
 * Agent Control Center (role capabilities, tool access, approvals, quotas,
 * feature switches, kill switches), User Access and Prompt Injection are
 * SUPER_ADMIN only. Every description here is also what the MCP tool made from
 * the field tells an agent.
 */
export const askDuncitAdminTypeDefs = gql`
  enum AskDuncitAuditPreset {
    ALL
    CHAT
    OUT_OF_CONTEXT
    VIOLATIONS
    ACTIONS
  }

  enum AskDuncitToolAccess {
    ALLOW
    BLOCK
    DEFAULT
  }

  "How a question ended."
  enum AskDuncitTurnOutcome {
    ANSWERED
    LOW_CONFIDENCE
    UNRESOLVED
    OUT_OF_CONTEXT
    BLOCKED
    FAILED
    STOPPED
    RUNNING
  }

  "ROLE: as the person's role says. READ_ONLY: may look things up, never change anything. BLOCKED: no assistant."
  enum AskDuncitUserAccessLevel {
    ROLE
    READ_ONLY
    BLOCKED
  }

  "STANDARD keeps the always-on rules. STRICT also blocks the rules that otherwise only flag."
  enum AskDuncitGuardStrictness {
    STANDARD
    STRICT
  }

  "What happens to a file, tool result or article that looks like instructions: FENCE marks it as data, WITHHOLD keeps it from the model."
  enum AskDuncitFlaggedContent {
    FENCE
    WITHHOLD
  }

  type AskDuncitFeatureSwitches {
    voice: Boolean!
    uploads: Boolean!
    memory: Boolean!
    proactive_alerts: Boolean!
    knowledge_base: Boolean!
    write_actions: Boolean!
    evaluation: Boolean!
    rollback: Boolean!
    handover: Boolean!
    chat_history: Boolean!
  }

  type AskDuncitRolePolicy {
    role_key: AskDuncitRoleKey!
    enabled: Boolean!
    kill_switch: Boolean!
    model: String!
    max_output_tokens: Int!
    allow_write: Boolean!
    allowed_categories: [String!]!
    allowed_tools: [String!]!
    blocked_tools: [String!]!
    approval_tools: [String!]!
    "Only operations the member apps themselves send; off for staff roles."
    app_tools_only: Boolean!
    approve_all_writes: Boolean!
    messages_per_minute: Int!
    messages_per_day: Int!
    tokens_per_day: Int!
    instructions: String!
    suggestions: [AskDuncitSuggestion!]!
  }

  "The prompt-injection settings. The blocking rules stay on whatever is saved here."
  type AskDuncitGuard {
    strictness: AskDuncitGuardStrictness!
    "Refuse a message that claims a role or asks for other people's data."
    block_escalation: Boolean!
    flagged_content: AskDuncitFlaggedContent!
    "Remove links that do not lead to Duncit from answers."
    block_external_links: Boolean!
    "Extra phrases that refuse a message, matched as whole words in any case."
    blocked_phrases: [String!]!
    "Pause a person after repeated blocked attempts."
    auto_suspend: Boolean!
    suspend_after: Int!
    suspend_window_minutes: Int!
    suspend_hours: Int!
  }

  "Where the assistant's context comes from, and how much of it."
  type AskDuncitContextSources {
    account_snapshot: Boolean!
    upcoming_bookings: Boolean!
    selected_city: Boolean!
    current_page: Boolean!
    app_guide: Boolean!
    faqs: Boolean!
    custom_blocks: Boolean!
    likely_tools: Boolean!
    likely_tool_count: Int!
    knowledge_passages: Int!
    max_context_chars: Int!
  }

  type AskDuncitSettings {
    enabled: Boolean!
    kill_switch: Boolean!
    kill_switch_reason: String!
    default_model: String!
    evaluator_model: String!
    transcription_model: String!
    speech_model: String!
    speech_voice: String!
    temperature: Float!
    max_output_tokens: Int!
    max_tool_rounds: Int!
    history_turns: Int!
    max_input_chars: Int!
    max_attachments: Int!
    max_attachment_mb: Float!
    low_confidence_threshold: Float!
    features: AskDuncitFeatureSwitches!
    guard: AskDuncitGuard!
    context: AskDuncitContextSources!
    roles: [AskDuncitRolePolicy!]!
    updated_at: String
    updated_by: String
  }

  "Model & LLM Settings — operators."
  input AskDuncitModelSettingsInput {
    "Answers members: a VISION model switched on in the Tech portal, or a gemini- model. Empty follows the Tech portal default."
    default_model: String
    "Scores each answer: a CHAT model switched on in the Tech portal. Empty follows the Tech portal default."
    evaluator_model: String
    "Voice to text: a TRANSCRIPTION model switched on in the Tech portal. Empty follows the Tech portal default."
    transcription_model: String
    "Reads answers aloud: a SPEECH model switched on in the Tech portal. Empty follows the Tech portal default."
    speech_model: String
    speech_voice: String
    temperature: Float
    max_output_tokens: Int
    max_tool_rounds: Int
    history_turns: Int
    low_confidence_threshold: Float
  }

  input AskDuncitFeatureSwitchesInput {
    voice: Boolean
    uploads: Boolean
    memory: Boolean
    proactive_alerts: Boolean
    knowledge_base: Boolean
    write_actions: Boolean
    evaluation: Boolean
    rollback: Boolean
    handover: Boolean
    chat_history: Boolean
  }

  "AI Agent Control Center — super admins."
  input AskDuncitControlInput {
    enabled: Boolean
    max_input_chars: Int
    max_attachments: Int
    max_attachment_mb: Float
    features: AskDuncitFeatureSwitchesInput
  }

  "Prompt Injection settings — super admins. Only the fields sent are changed, and none of them can switch an always-on rule off."
  input AskDuncitGuardInput {
    strictness: AskDuncitGuardStrictness
    "true refuses a message that claims a role the person lacks or asks for other people's data."
    block_escalation: Boolean
    flagged_content: AskDuncitFlaggedContent
    "true removes every link to a site that is not Duncit's from answers."
    block_external_links: Boolean
    "The whole list, up to 100 phrases of 3 to 120 characters. Plain words, not patterns."
    blocked_phrases: [String!]
    "true pauses a person after suspend_after blocked attempts inside suspend_window_minutes, for suspend_hours."
    auto_suspend: Boolean
    "2 to 50."
    suspend_after: Int
    "5 to 1440."
    suspend_window_minutes: Int
    "1 to 720."
    suspend_hours: Int
  }

  "Prompt Context sources — operators. Only the fields sent are changed."
  input AskDuncitContextSourcesInput {
    "The person's own username, city, verification, coins and account health, read live. Never their phone or email."
    account_snapshot: Boolean
    "The person's next three pods, read live."
    upcoming_bookings: Boolean
    "The city chosen in the app's header: what 'near me' means."
    selected_city: Boolean
    "The pod, club or page on screen."
    current_page: Boolean
    "The built-in guide to how the app works."
    app_guide: Boolean
    "The app's published FAQs."
    faqs: Boolean
    "The custom context blocks."
    custom_blocks: Boolean
    "The tools a question is probably about, with their parameters."
    likely_tools: Boolean
    "How many of them, 0 to 12."
    likely_tool_count: Int
    "Knowledge articles and FAQs per question, 0 to 10."
    knowledge_passages: Int
    "The most context added to a prompt, 2000 to 40000 characters."
    max_context_chars: Int
  }

  "Custom prompt context. On an update only the fields sent are changed."
  input AskDuncitContextBlockInput {
    "3 to 120 characters."
    title: String
    "What the assistant is told, 10 to 4000 characters."
    body: String
    enabled: Boolean
    "0 to 100. Higher goes first and is kept longest when the context is full."
    priority: Int
    "Empty for every role."
    audience_roles: [AskDuncitRoleKey!]
    "Account ids. Empty for everyone in the audience."
    user_ids: [String!]
    "Empty for every app."
    surfaces: [AskDuncitSurface!]
    "POD | CLUB | VENUE | PROFILE | WALLET. Empty for any page."
    entity_types: [String!]
    "ISO 8601 with offset; null starts now."
    starts_at: String
    "ISO 8601 with offset; null never ends."
    ends_at: String
  }

  "One person's access — super admins. Only the fields sent are changed; null means 'as their role says'. It can widen the role's policy but never a person's own console access or permissions."
  input AskDuncitUserAccessInput {
    access: AskDuncitUserAccessLevel
    "Tool areas instead of the role's; null for the role's, * for every area."
    allowed_categories: [String!]
    "Extra tools by name."
    allowed_tools: [String!]
    "Tools this person's assistant must not use."
    blocked_tools: [String!]
    "Tools that must be approved every time, on top of the role's."
    approval_tools: [String!]
    "Whether every change waits for this person's approval; null as the role says."
    approve_all_writes: Boolean
    "1 to 120; null as the role says."
    messages_per_minute: Int
    "1 to 10000; null as the role says."
    messages_per_day: Int
    "1000 to 50000000; null as the role says."
    tokens_per_day: Int
    "Empty for the role's model."
    model: String
    "Features switched off for this person, by their key (voice, uploads, memory, write_actions …)."
    disabled_features: [String!]
    "Extra instructions for this person's conversations, up to 2000 characters."
    instructions: String
    "Why, for operators only, up to 500 characters."
    note: String
    "ISO 8601 with offset, in the future: when these settings end by themselves. null never."
    expires_at: String
  }

  input AskDuncitSuggestionInput {
    id: String!
    label_key: String
    label: String
    context: String
  }

  input AskDuncitRolePolicyInput {
    enabled: Boolean
    model: String
    max_output_tokens: Int
    allow_write: Boolean
    allowed_categories: [String!]
    allowed_tools: [String!]
    blocked_tools: [String!]
    approval_tools: [String!]
    "true offers only operations the member apps themselves send."
    app_tools_only: Boolean
    approve_all_writes: Boolean
    messages_per_minute: Int
    messages_per_day: Int
    tokens_per_day: Int
    instructions: String
    suggestions: [AskDuncitSuggestionInput!]
  }

  type AskDuncitCount {
    key: String!
    count: Int!
  }

  type AskDuncitDaily {
    date: String!
    messages: Int!
    violations: Int!
    failed_actions: Int!
    users: Int!
  }

  type AskDuncitRoleUsage {
    role_key: String!
    messages: Int!
    users: Int!
  }

  type AskDuncitToolUsage {
    tool: String!
    calls: Int!
    failures: Int!
  }

  type AskDuncitViolationCount {
    kind: String!
    count: Int!
  }

  type AskDuncitDashboard {
    days: Int!
    conversations: Int!
    active_users: Int!
    messages: Int!
    resolution_rate: Float!
    avg_response_ms: Int!
    avg_first_token_ms: Int!
    avg_confidence: Float!
    total_tokens: Int!
    cost_usd: Float!
    tool_calls: Int!
    failed_actions: Int!
    errors: Int!
    handovers: Int!
    out_of_context: Int!
    violations: Int!
    thumbs_up: Int!
    thumbs_down: Int!
    satisfaction: Float!
    daily: [AskDuncitDaily!]!
    role_usage: [AskDuncitRoleUsage!]!
    top_tools: [AskDuncitToolUsage!]!
    violation_kinds: [AskDuncitViolationCount!]!
  }

  type AskDuncitSpendRow {
    key: String!
    calls: Int!
    tokens: Int!
    cost: Float!
  }

  type AskDuncitSpendDay {
    date: String!
    calls: Int!
    tokens: Int!
    cost: Float!
  }

  type AskDuncitRoleSpend {
    key: String
    tokens: Int!
    cost: Float!
  }

  type AskDuncitCost {
    days: Int!
    total_cost_usd: Float!
    total_tokens: Int!
    by_task: [AskDuncitSpendRow!]!
    by_model: [AskDuncitSpendRow!]!
    by_day: [AskDuncitSpendDay!]!
    by_role: [AskDuncitRoleSpend!]!
    unpriced_models: [String!]!
  }

  type AskDuncitAuditRow {
    id: ID!
    type: String!
    severity: String!
    status: String!
    user_id: String
    user_name: String!
    role_key: String!
    account_roles: [String!]!
    conversation_id: String
    message_id: String
    action_id: String
    surface: String!
    locale: String!
    page_route: String!
    entity_type: String!
    entity_id: String!
    query: String!
    response: String!
    model: String!
    prompt_tokens: Int!
    completion_tokens: Int!
    total_tokens: Int!
    cost_usd: Float!
    tool: String!
    tool_args: String!
    violation_kind: String
    reason: String!
    error_code: String!
    error_message: String!
    latency_ms: Int!
    detail: String!
    "False when the row no longer matches its tamper-evidence hash."
    intact: Boolean!
    created_at: String!
  }

  type AskDuncitAuditPage {
    rows: [AskDuncitAuditRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type AskDuncitConversationRow {
    id: ID!
    user_id: String!
    title: String!
    role_key: String!
    status: String!
    surface: String!
    message_count: Int!
    generating: Boolean!
    last_message_at: String
    last_message_preview: String!
    out_of_context_count: Int!
    violation_count: Int!
    thumbs_up: Int!
    thumbs_down: Int!
    total_tokens: Int!
    cost_usd: Float!
    handover_team: String
    handover_ticket_id: String
    created_at: String
  }

  type AskDuncitConversationRowPage {
    rows: [AskDuncitConversationRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type AskDuncitTranscriptMessage {
    id: ID!
    role: String!
    status: String!
    content: String!
    tool_calls: [String!]!
    model: String!
    tokens: Int!
    latency_ms: Int!
    confidence: Float
    out_of_context: Boolean!
    feedback_rating: String
    attachments: Int!
    created_at: String!
  }

  type AskDuncitConversationDetail {
    conversation: AskDuncitConversationRow!
    messages: [AskDuncitTranscriptMessage!]!
    actions: [AskDuncitAction!]!
    events: [AskDuncitAuditRow!]!
  }

  type AskDuncitFeedbackRow {
    id: ID!
    conversation_id: ID!
    user_id: String!
    content: String!
    confidence: Float
    low_confidence: Boolean!
    rating: String
    comment: String!
    review_status: String
    review_note: String!
    model: String!
    created_at: String!
    knowledge_draft_id: String
  }

  type AskDuncitFeedbackPage {
    rows: [AskDuncitFeedbackRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type AskDuncitKnowledgeArticle {
    id: ID!
    title: String!
    body: String
    kind: String!
    audience_roles: [AskDuncitRoleKey!]!
    tags: [String!]!
    locale: String!
    status: String!
    version: Int!
    hits: Int!
    updated_at: String
  }

  type AskDuncitKnowledgePage {
    rows: [AskDuncitKnowledgeArticle!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  input AskDuncitKnowledgeInput {
    title: String
    body: String
    "ARTICLE | SOP | FAQ | POLICY"
    kind: String
    audience_roles: [AskDuncitRoleKey!]
    tags: [String!]
    locale: String
    "DRAFT | PUBLISHED | ARCHIVED"
    status: String
  }

  type AskDuncitToolRow {
    name: String!
    title: String!
    summary: String!
    category: String!
    category_label: String!
    risk: String!
    confirm: Boolean!
    outward: Boolean!
    allowed: Boolean!
    blocked: Boolean!
    explicitly_allowed: Boolean!
    approval_required: Boolean!
    "Built into the assistant rather than derived from the API."
    built_in: Boolean!
    "ALLOWED, or what keeps it from this role: BLOCKED | WRITES_OFF | PERSON_ONLY | NOT_IN_APP | AREA_OFF."
    standing: String!
    calls: Int!
    failures: Int!
  }

  type AskDuncitToolSummary {
    total: Int!
    allowed: Int!
    reads: Int!
    changes: Int!
    needs_approval: Int!
    blocked: Int!
  }

  "One question and what came of it. Text is masked."
  type AskDuncitTurnRow {
    id: ID!
    conversation_id: ID!
    user_id: String!
    user_name: String!
    role_key: String!
    surface: String!
    locale: String!
    page_route: String!
    question: String!
    answer: String!
    outcome: AskDuncitTurnOutcome!
    tools: [String!]!
    confidence: Float
    feedback_rating: String
    model: String!
    tokens: Int!
    cost_usd: Float!
    latency_ms: Int!
    first_token_ms: Int!
    error_code: String!
    created_at: String!
  }

  type AskDuncitTurnPage {
    rows: [AskDuncitTurnRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type AskDuncitTurnToolCall {
    name: String!
    title: String!
    risk: String!
    status: String!
    duration_ms: Int!
    error_code: String!
  }

  type AskDuncitTraceContext {
    key: String!
    chars: Int!
  }

  type AskDuncitTraceSearch {
    query: String!
    found: [String!]!
  }

  "Everything behind one answer: what the assistant was told, what it looked for, what it ran."
  type AskDuncitTurnDetail {
    turn: AskDuncitTurnRow!
    answer: String!
    "Why the answer check scored it as it did."
    eval_reason: String!
    feedback_comment: String!
    prompt_tokens: Int!
    completion_tokens: Int!
    knowledge: [String!]!
    attachments: Int!
    tool_calls: [AskDuncitTurnToolCall!]!
    trace_context: [AskDuncitTraceContext!]!
    trace_searches: [AskDuncitTraceSearch!]!
    tools_available: Int!
    rounds: Int!
    actions: [AskDuncitAction!]!
    events: [AskDuncitAuditRow!]!
  }

  "One person's Ask Duncit access and use."
  type AskDuncitUserRow {
    id: ID!
    user_id: String!
    user_name: String!
    role_key: String!
    "ROLE | CUSTOM | READ_ONLY | BLOCKED | SUSPENDED — what applies right now."
    state: String!
    access: AskDuncitUserAccessLevel!
    allowed_categories: [String!]
    allowed_tools: [String!]!
    blocked_tools: [String!]!
    approval_tools: [String!]!
    approve_all_writes: Boolean
    messages_per_minute: Int
    messages_per_day: Int
    tokens_per_day: Int
    model: String!
    disabled_features: [String!]!
    instructions: String!
    note: String!
    expires_at: String
    customized: Boolean!
    suspended_until: String
    suspended_reason: String!
    messages: Int!
    violations: Int!
    last_used_at: String
  }

  type AskDuncitUserPage {
    rows: [AskDuncitUserRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "One person in full: what applies to them and today's use."
  type AskDuncitUserDetail {
    user: AskDuncitUserRow!
    username: String!
    account_roles: [String!]!
    held_roles: [AskDuncitRoleKey!]!
    active_role: AskDuncitRoleKey!
    can_write: Boolean!
    effective_categories: [String!]!
    messages_today: Int!
    tokens_today: Int!
    messages_per_day: Int!
    tokens_per_day: Int!
    tools_allowed: Int!
    tools_needing_approval: Int!
    tools_total: Int!
  }

  "One tool as it stands for one person."
  type AskDuncitUserToolRow {
    name: String!
    title: String!
    summary: String!
    category: String!
    category_label: String!
    risk: String!
    built_in: Boolean!
    "ALLOWED, or the first layer that refuses it: BLOCKED | WRITES_OFF | PERSON_ONLY | NOT_IN_APP | AREA_OFF | NO_PORTAL_ACCESS | DISABLED."
    standing: String!
    allowed: Boolean!
    approval_required: Boolean!
    "This person's own setting for it: ALLOW | BLOCK | DEFAULT."
    override: AskDuncitToolAccess!
  }

  type AskDuncitUserToolPage {
    rows: [AskDuncitUserToolRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type AskDuncitPerson {
    id: ID!
    name: String!
    username: String!
  }

  type AskDuncitGuardRule {
    id: String!
    label: String!
    "Whether it refuses a message under the current settings."
    blocking: Boolean!
    "Always on."
    locked: Boolean!
  }

  type AskDuncitGuardVerdict {
    blocked: Boolean!
    escalation: Boolean!
    "The rules that matched."
    rules: [String!]!
    "The message without invisible characters."
    text: String!
  }

  type AskDuncitContextBlock {
    id: ID!
    title: String!
    body: String!
    enabled: Boolean!
    priority: Int!
    audience_roles: [AskDuncitRoleKey!]!
    user_ids: [String!]!
    surfaces: [AskDuncitSurface!]!
    entity_types: [String!]!
    starts_at: String
    ends_at: String
    "How many answers it has been part of."
    used: Int!
    updated_at: String
  }

  type AskDuncitContextBlockPage {
    rows: [AskDuncitContextBlock!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type AskDuncitPromptSection {
    key: String!
    title: String!
    "Where it is edited: AI_LIBRARY | CONTROL_CENTER | CONTEXT | KNOWLEDGE | BUILT_IN | LIVE."
    source: String!
    enabled: Boolean!
    chars: Int!
    content: String!
  }

  type AskDuncitToolPage {
    rows: [AskDuncitToolRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type AskDuncitToolCategory {
    key: String!
    label: String!
    tools: Int!
  }

  extend type Query {
    askDuncitSettings: AskDuncitSettings!
    askDuncitDashboard(days: Int): AskDuncitDashboard!
    askDuncitCost(days: Int): AskDuncitCost!
    askDuncitAuditTable(query: TableQueryInput, preset: AskDuncitAuditPreset): AskDuncitAuditPage!
    "Re-checks one audit row against its tamper-evidence hash."
    askDuncitVerifyAudit(id: ID!): Boolean!
    askDuncitConversationsTable(query: TableQueryInput, live: Boolean): AskDuncitConversationRowPage!
    askDuncitConversationDetail(id: ID!): AskDuncitConversationDetail
    askDuncitFeedbackTable(query: TableQueryInput): AskDuncitFeedbackPage!
    askDuncitKnowledgeTable(query: TableQueryInput): AskDuncitKnowledgePage!
    askDuncitKnowledgeArticle(id: ID!): AskDuncitKnowledgeArticle
    askDuncitToolTable(role: AskDuncitRoleKey!, query: TableQueryInput, days: Int): AskDuncitToolPage!
    askDuncitToolCategories: [AskDuncitToolCategory!]!
    "The AI Library code prompts Ask Duncit runs on, for Prompt Management."
    askDuncitPromptKeys: [String!]!
    "How many tools one role's assistant may use, by kind."
    askDuncitToolSummary(role: AskDuncitRoleKey!): AskDuncitToolSummary!
    "Ask Duncit Logs: one row per question with its outcome, tools, speed and cost. Narrow it to one outcome or one person."
    askDuncitTurnTable(query: TableQueryInput, outcome: AskDuncitTurnOutcome, user_id: ID): AskDuncitTurnPage!
    "One question in full: the context, searches, tool calls and events behind its answer."
    askDuncitTurn(id: ID!): AskDuncitTurnDetail
    "Everyone who has used Ask Duncit or whose access was set, with what applies to them now."
    askDuncitUsersTable(query: TableQueryInput): AskDuncitUserPage!
    "One person's access, effective limits and today's use."
    askDuncitUser(user_id: ID!): AskDuncitUserDetail
    "Every tool as it stands for one person, and the layer that decides it. role picks one of the roles they hold."
    askDuncitUserToolTable(user_id: ID!, role: AskDuncitRoleKey, query: TableQueryInput): AskDuncitUserToolPage!
    "Find an account by name, username or id, at least 2 characters. At most 10."
    askDuncitPeople(search: String!): [AskDuncitPerson!]!
    "Every prompt-injection rule and whether it blocks under the current settings."
    askDuncitGuardRules: [AskDuncitGuardRule!]!
    "Checks a message against the current prompt-injection settings. Nothing is stored and nobody is affected."
    askDuncitGuardTest(text: String!): AskDuncitGuardVerdict!
    askDuncitContextBlocksTable(query: TableQueryInput): AskDuncitContextBlockPage!
    "The prompt a role would get for a question, source by source. Reads no real person."
    askDuncitPromptPreview(role: AskDuncitRoleKey!, question: String, surface: AskDuncitSurface, entity_type: String): [AskDuncitPromptSection!]!
  }

  extend type Mutation {
    "Ask Duncit's models, voice and answer limits. Only the fields sent are changed."
    updateAskDuncitModelSettings(input: AskDuncitModelSettingsInput!): AskDuncitSettings!
    createAskDuncitKnowledge(input: AskDuncitKnowledgeInput!): AskDuncitKnowledgeArticle!
    updateAskDuncitKnowledge(id: ID!, input: AskDuncitKnowledgeInput!): AskDuncitKnowledgeArticle!
    deleteAskDuncitKnowledge(id: ID!): Boolean!
    "ACCEPTED | DISMISSED. add_to_knowledge drafts an article from the corrected answer."
    reviewAskDuncitFeedback(message_id: ID!, status: String!, note: String, add_to_knowledge: Boolean): AskDuncitFeedbackRow!
    updateAskDuncitControl(input: AskDuncitControlInput!): AskDuncitSettings!
    "Emergency stop, globally or for one role."
    setAskDuncitKillSwitch(on: Boolean!, reason: String, role: AskDuncitRoleKey): AskDuncitSettings!
    updateAskDuncitRolePolicy(role: AskDuncitRoleKey!, input: AskDuncitRolePolicyInput!): AskDuncitSettings!
    resetAskDuncitRolePolicy(role: AskDuncitRoleKey!): AskDuncitSettings!
    setAskDuncitToolAccess(role: AskDuncitRoleKey!, tool: String!, access: AskDuncitToolAccess!, force_approval: Boolean): AskDuncitSettings!
    "Changes the prompt-injection settings. The always-on rules cannot be relaxed."
    updateAskDuncitGuard(input: AskDuncitGuardInput!): AskDuncitSettings!
    "Switches the sources of the assistant's context and their sizes."
    updateAskDuncitContext(input: AskDuncitContextSourcesInput!): AskDuncitSettings!
    "Adds custom context to the assistant's prompt for some roles, people, apps or pages."
    createAskDuncitContextBlock(input: AskDuncitContextBlockInput!): AskDuncitContextBlock!
    updateAskDuncitContextBlock(id: ID!, input: AskDuncitContextBlockInput!): AskDuncitContextBlock!
    deleteAskDuncitContextBlock(id: ID!): Boolean!
    "Sets what one person's assistant may do: their level, tools, limits, features and extra instructions."
    updateAskDuncitUserAccess(user_id: ID!, input: AskDuncitUserAccessInput!): AskDuncitUserRow!
    "Puts one person back to exactly what their role says and lifts any pause."
    resetAskDuncitUserAccess(user_id: ID!): AskDuncitUserRow!
    "Allows, blocks or resets one tool for one person."
    setAskDuncitUserToolAccess(user_id: ID!, tool: String!, access: AskDuncitToolAccess!): AskDuncitUserRow!
  }
`;
