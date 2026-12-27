/** Duncit Workflows. Every field is also an MCP tool, so the descriptions here are what an AI client reads. */
export const workflowTypeDefs = /* GraphQL */ `
  enum WorkflowStatus {
    DRAFT
    ACTIVE
    PAUSED
    ARCHIVED
  }

  enum WorkflowSource {
    PORTAL
    MCP
    AI
    TEMPLATE
    COPY
  }

  "ALWAYS: every change waits for a person. RISKY: what removes, pays, approves or reaches outside Duncit. TRUSTED: only what the safety settings always hold back."
  enum WorkflowApprovalMode {
    ALWAYS
    RISKY
    TRUSTED
  }

  "What starting it does while a run is still going: SKIP, QUEUE behind it, or ALLOW both."
  enum WorkflowConcurrency {
    SKIP
    QUEUE
    ALLOW
  }

  enum WorkflowInputType {
    TEXT
    LONG_TEXT
    NUMBER
    BOOLEAN
    DATE
    SELECT
    JSON
  }

  enum WorkflowIssueLevel {
    ERROR
    WARNING
  }

  enum WorkflowRunStatus {
    QUEUED
    RUNNING
    PAUSED
    WAITING
    SUCCEEDED
    FAILED
    STOPPED
    SKIPPED
  }

  "TEST reads for real and changes nothing."
  enum WorkflowRunMode {
    LIVE
    TEST
  }

  enum WorkflowRunTrigger {
    MANUAL
    SCHEDULE
    MCP
    SUBFLOW
    RERUN
    "A message or a comment that came in."
    EVENT
  }

  enum WorkflowRevertStatus {
    NONE
    REVERTED
    PARTIAL
    FAILED
  }

  enum WorkflowStepStatus {
    RUNNING
    WAITING
    SUCCEEDED
    FAILED
    SKIPPED
    INTERRUPTED
  }

  enum WorkflowStopMode {
    AFTER_STEP
    NOW
  }

  enum WorkflowRetryMode {
    RETRY
    SKIP
  }

  enum WorkflowApprovalKind {
    STEP
    CHANGE
    DECISION
  }

  enum WorkflowApprovalStatus {
    PENDING
    APPROVED
    REJECTED
    EXPIRED
    CANCELLED
  }

  enum WorkflowDecisionKind {
    DECISION
    AGENT_ACTION
  }

  enum WorkflowDecisionVerdict {
    PENDING
    CORRECT
    WRONG
  }

  enum WorkflowDecisionMaker {
    AI
    PERSON
    FALLBACK
  }

  enum WorkflowImprovementStatus {
    NEW
    APPLIED
    DISMISSED
  }

  "One step. config_json holds the settings of its kind (workflowNodeKinds)."
  type WorkflowNode {
    id: String!
    kind: String!
    title: String!
    notes: String!
    config_json: String!
    x: Float!
    y: Float!
    "Every exit it can leave by."
    exits: [String!]!
    "The Duncit tool it runs with these settings; empty when it runs none."
    tool: String!
  }

  type WorkflowEdge {
    id: String!
    source: String!
    "The exit of the source it leaves by."
    source_handle: String!
    target: String!
  }

  "A value a run is started with, read by steps as {{input.key}}."
  type WorkflowInputField {
    key: String!
    label: String!
    type: WorkflowInputType!
    required: Boolean!
    default_value: String!
    help: String!
    options: [String!]!
  }

  type WorkflowIssue {
    "Empty: the workflow as a whole."
    node_id: String!
    field: String!
    level: WorkflowIssueLevel!
    message: String!
  }

  type WorkflowTrustedStep {
    node_id: String!
    tool: String!
    by_name: String!
    at: String!
  }

  type Workflow {
    id: ID!
    name: String!
    description: String!
    tags: [String!]!
    status: WorkflowStatus!
    source: WorkflowSource!
    version: Int!
    nodes: [WorkflowNode!]!
    edges: [WorkflowEdge!]!
    inputs: [WorkflowInputField!]!
    "What is wrong with the drawing. An ERROR stops it from running."
    issues: [WorkflowIssue!]!
    approval_mode: WorkflowApprovalMode!
    concurrency: WorkflowConcurrency!
    max_minutes: Int!
    notify_on_failure: Boolean!
    trusted_steps: [WorkflowTrustedStep!]!
    owner_id: ID!
    owner_name: String!
    run_count: Int!
    last_run_at: String
    last_status: String!
    created_at: String!
    updated_at: String!
  }

  type WorkflowRow {
    id: ID!
    name: String!
    description: String!
    tags: [String!]!
    status: WorkflowStatus!
    source: WorkflowSource!
    version: Int!
    approval_mode: WorkflowApprovalMode!
    owner_name: String!
    run_count: Int!
    success_count: Int!
    failure_count: Int!
    "Runs that ended well with nothing to show and nothing changed."
    no_output_count: Int!
    "0 to 1. Null: never ran."
    success_rate: Float
    average_ms: Int
    "1 to 5. Null: nobody rated it."
    rating: Float
    rating_count: Int!
    "0 to 100. Null: never ran."
    effectiveness: Int
    last_run_at: String
    last_status: String!
    next_run_at: String
    created_at: String!
    updated_at: String!
  }

  type WorkflowTablePage {
    rows: [WorkflowRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WorkflowVersion {
    id: ID!
    version: Int!
    note: String!
    node_count: Int!
    created_by_name: String!
    created_at: String!
  }

  "One setting of a step kind."
  type WorkflowFieldSpec {
    name: String!
    "TEXT, LONG_TEXT, NUMBER, BOOLEAN, SELECT, VALUE, ARGS (a JSON object), TOOL, WORKFLOW, RULES ([{left, operator, right}]), OPTIONS ([{key, label, when}]) or LIST."
    type: String!
    required: Boolean!
    "It takes {{references}}."
    template: Boolean!
    options: [String!]!
    min: Float
    max: Float
    default_json: String!
    help: String!
  }

  type WorkflowNodeKind {
    kind: String!
    group: String!
    label: String!
    description: String!
    "The exits with default settings. Some settings add exits: options, on_error branch, on_empty branch."
    exits: [String!]!
    fields: [WorkflowFieldSpec!]!
  }

  "What a workflow step can be, and how its values refer to inputs and earlier steps."
  type WorkflowNodeCatalog {
    kinds: [WorkflowNodeKind!]!
    rule_operators: [String!]!
    "After a reference, as in {{steps.find.items | count}}."
    pipes: [String!]!
  }

  type WorkflowTool {
    name: String!
    title: String!
    category: String!
    "READ, WRITE or DESTRUCTIVE."
    risk: String!
    summary: String!
    "It waits for a person in a workflow whose rule is RISKY."
    risky: Boolean!
    "The safety settings always hold it back."
    always_asks: Boolean!
    "Its arguments as JSON Schema. Only on workflowTool."
    parameters_json: String
  }

  type WorkflowToolPage {
    tools: [WorkflowTool!]!
    total: Int!
  }

  type WorkflowToolCategory {
    key: String!
    label: String!
    count: Int!
  }

  type WorkflowTemplate {
    key: String!
    name: String!
    description: String!
    area: String!
    node_count: Int!
    inputs: [WorkflowInputField!]!
  }

  type WorkflowRunRow {
    id: ID!
    workflow_id: ID!
    workflow_name: String!
    version: Int!
    status: WorkflowRunStatus!
    mode: WorkflowRunMode!
    trigger: WorkflowRunTrigger!
    started_by_name: String!
    message: String!
    error_message: String!
    "Ended well with nothing to show."
    no_output: Boolean!
    "APPROVAL, DELAY, SUBFLOW or SETTINGS while it waits or is paused."
    wait_kind: String!
    resume_at: String
    "PAUSE, STOP or CANCEL while one is on its way."
    control: String!
    "Time spent working; waiting left out."
    active_ms: Int!
    tokens_used: Int!
    tool_calls: Int!
    changes: Int!
    revert_status: WorkflowRevertStatus!
    created_at: String!
    started_at: String
    finished_at: String
  }

  type WorkflowRunTablePage {
    rows: [WorkflowRunRow!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WorkflowStepRevert {
    "REVERTED, FAILED or NOT_POSSIBLE."
    status: String!
    tool: String!
    message: String!
    at: String!
  }

  type WorkflowRunStep {
    id: ID!
    "Its place: send, or each_post[2]/send inside a loop, or agent#3 for an agent's own action."
    key: String!
    node_id: String!
    kind: String!
    title: String!
    parent_key: String!
    status: WorkflowStepStatus!
    attempts: Int!
    "The exit it left by."
    exit: String!
    "What it worked with, references filled in. Cut when it is long."
    input_json: String!
    "What it answered. Cut when it is long."
    output_json: String!
    output_cut: Boolean!
    no_output: Boolean!
    error_code: String!
    error_message: String!
    tool: String!
    risk: String!
    reason: String!
    changed: Boolean!
    simulated: Boolean!
    tokens_used: Int!
    approval_id: String!
    decision_id: String!
    child_run_id: String!
    revert: WorkflowStepRevert
    started_at: String!
    finished_at: String
    duration_ms: Int!
  }

  type WorkflowRun {
    id: ID!
    workflow_id: ID!
    workflow_name: String!
    version: Int!
    nodes: [WorkflowNode!]!
    edges: [WorkflowEdge!]!
    status: WorkflowRunStatus!
    mode: WorkflowRunMode!
    trigger: WorkflowRunTrigger!
    started_by_name: String!
    run_as_name: String!
    schedule_id: String!
    parent_run_id: String!
    inputs_json: String!
    output_json: String!
    output_cut: Boolean!
    no_output: Boolean!
    message: String!
    error_code: String!
    error_message: String!
    error_node_id: String!
    wait_kind: String!
    resume_at: String
    control: String!
    active_ms: Int!
    tokens_used: Int!
    tool_calls: Int!
    changes: Int!
    revert_status: WorkflowRevertStatus!
    reverted_by_name: String!
    reverted_at: String
    created_at: String!
    started_at: String
    finished_at: String
    steps: [WorkflowRunStep!]!
    "Your own rating of this run, if you gave one."
    my_rating: Int
  }

  "One change a run made, and whether there is an exact way back."
  type WorkflowUndoStep {
    step_id: ID!
    title: String!
    tool: String!
    possible: Boolean!
    undo_tool: String!
    undo_args_json: String!
    message: String!
  }

  type WorkflowSchedule {
    id: ID!
    workflow_id: ID!
    workflow_name: String!
    workflow_status: String!
    name: String!
    "Five fields: minute hour day month weekday."
    cron: String!
    timezone: String!
    enabled: Boolean!
    inputs_json: String!
    starts_at: String
    ends_at: String
    "0: no end."
    max_runs: Int!
    run_count: Int!
    next_run_at: String
    last_run_at: String
    last_run_id: String!
    "Why the last one did not start, when it did not."
    last_note: String!
    created_by_name: String!
  }

  type WorkflowScheduleTablePage {
    rows: [WorkflowSchedule!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WorkflowCronPreview {
    timezone: String!
    next: [String!]!
  }

  type WorkflowApprovalOption {
    key: String!
    label: String!
  }

  type WorkflowApproval {
    id: ID!
    run_id: ID!
    workflow_id: ID!
    workflow_name: String!
    node_id: String!
    kind: WorkflowApprovalKind!
    title: String!
    message: String!
    tool: String!
    risk: String!
    "Exactly what runs when it is approved."
    args_json: String!
    options: [WorkflowApprovalOption!]!
    choice: String!
    status: WorkflowApprovalStatus!
    expires_at: String!
    decided_by_name: String!
    decided_at: String
    note: String!
    created_at: String!
  }

  type WorkflowApprovalTablePage {
    rows: [WorkflowApproval!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WorkflowDecision {
    id: ID!
    run_id: ID!
    workflow_id: ID!
    workflow_name: String!
    node_id: String!
    kind: WorkflowDecisionKind!
    question: String!
    options: [String!]!
    choice: String!
    choice_label: String!
    reasoning: String!
    "0 to 1. Null: not asked."
    confidence: Float
    made_by: WorkflowDecisionMaker!
    model: String!
    mode: WorkflowRunMode!
    verdict: WorkflowDecisionVerdict!
    better_choice: String!
    lesson: String!
    reviewed_by_name: String!
    reviewed_at: String
    created_at: String!
  }

  type WorkflowDecisionTablePage {
    rows: [WorkflowDecision!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  "What to do next time, told to every AI decision it applies to."
  type WorkflowLesson {
    id: ID!
    "Empty: every workflow."
    workflow_id: String!
    workflow_name: String!
    node_id: String!
    text: String!
    active: Boolean!
    used_count: Int!
    created_by_name: String!
    created_at: String!
    updated_at: String!
  }

  type WorkflowLessonTablePage {
    rows: [WorkflowLesson!]!
    total: Int!
    page: Int!
    page_size: Int!
  }

  type WorkflowTotals {
    runs: Int!
    succeeded: Int!
    failed: Int!
    stopped: Int!
    no_output: Int!
    tokens_used: Int!
    changes: Int!
    tool_calls: Int!
    "Null: nothing ended."
    success_rate: Float
    average_ms: Int
  }

  type WorkflowDecisionTotals {
    total: Int!
    correct: Int!
    wrong: Int!
    pending: Int!
    "Of the reviewed ones. Null: none reviewed."
    accuracy: Float
  }

  type WorkflowDay {
    date: String!
    runs: Int!
    succeeded: Int!
    failed: Int!
    stopped: Int!
    no_output: Int!
    average_ms: Int!
  }

  type WorkflowTopRow {
    workflow_id: ID!
    name: String!
    runs: Int!
    failed: Int!
    no_output: Int!
    success_rate: Float
  }

  type WorkflowFailureCause {
    code: String!
    count: Int!
    message: String!
  }

  type WorkflowDashboard {
    totals: WorkflowTotals!
    decisions: WorkflowDecisionTotals!
    workflows_total: Int!
    workflows_active: Int!
    workflows_draft: Int!
    workflows_paused: Int!
    schedules_active: Int!
    approvals_waiting: Int!
    by_day: [WorkflowDay!]!
    top_workflows: [WorkflowTopRow!]!
    failure_causes: [WorkflowFailureCause!]!
    waiting: [WorkflowApproval!]!
    running: [WorkflowRunRow!]!
    upcoming: [WorkflowSchedule!]!
    "All workflows are paused in Workflow Settings."
    paused: Boolean!
  }

  "What the effectiveness score is made of, 0 to 1 each. Null: not measured, and left out of the score."
  type WorkflowScoreParts {
    success_rate: Float
    useful_rate: Float
    rating: Float
    decision_accuracy: Float
  }

  type WorkflowRating {
    id: ID!
    run_id: String!
    user_name: String!
    stars: Int!
    comment: String!
    created_at: String!
  }

  type WorkflowInsights {
    totals: WorkflowTotals!
    "0 to 100. Null: it never ran."
    score: Int
    parts: WorkflowScoreParts!
    rating: Float
    rating_count: Int!
    decisions: WorkflowDecisionTotals!
    approvals_approved: Int!
    approvals_rejected: Int!
    by_day: [WorkflowDay!]!
    failure_causes: [WorkflowFailureCause!]!
    ratings: [WorkflowRating!]!
  }

  type WorkflowNodeStats {
    node_id: String!
    executions: Int!
    succeeded: Int!
    failed: Int!
    waiting: Int!
    no_output: Int!
    changes: Int!
    tokens_used: Int!
    success_rate: Float
    average_ms: Int
    max_ms: Int
    last_at: String
    last_status: String!
    last_error: String!
  }

  type WorkflowImprovement {
    id: ID!
    title: String!
    detail: String!
    "HIGH, MEDIUM or LOW."
    impact: String!
    node_ids: [String!]!
    status: WorkflowImprovementStatus!
    created_at: String!
  }

  type WorkflowSettings {
    "The kill switch: nothing starts and nothing carries on."
    paused: Boolean!
    paused_by_name: String!
    paused_at: String
    "Empty: the Tech portal default."
    default_model: String!
    allow_agents: Boolean!
    max_parallel_runs: Int!
    max_runs_per_day: Int!
    approval_hours: Int!
    retention_days: Int!
    notify_approvals_email: Boolean!
    "Changes in these tool categories always wait for a person."
    always_ask_categories: [String!]!
    blocked_tools: [String!]!
    updated_by_name: String!
    updated_at: String
  }

  input WorkflowDetailsInput {
    name: String!
    description: String
    tags: [String!]
    approval_mode: WorkflowApprovalMode
    concurrency: WorkflowConcurrency
    max_minutes: Int
    notify_on_failure: Boolean
  }

  input WorkflowNodeInput {
    "A short name: a letter first, then letters, numbers and _. Other steps refer to it as {{steps.id}}."
    id: String!
    kind: String!
    title: String
    notes: String
    "The settings of its kind as a JSON object (workflowNodeKinds)."
    config_json: String
    "Leave every position out and the steps are placed by themselves."
    x: Float
    y: Float
  }

  input WorkflowEdgeInput {
    source: String!
    "The exit it leaves by. Default next."
    source_handle: String
    target: String!
  }

  input WorkflowInputFieldInput {
    key: String!
    label: String
    type: WorkflowInputType
    required: Boolean
    default_value: String
    help: String
    options: [String!]
  }

  input WorkflowGraphInput {
    nodes: [WorkflowNodeInput!]!
    edges: [WorkflowEdgeInput!]!
    "Leave it out to keep the inputs as they are."
    inputs: [WorkflowInputFieldInput!]
    "What changed, for the version list."
    note: String
  }

  input WorkflowAddNodeInput {
    "Leave it out and one is made from the kind."
    id: String
    kind: String!
    title: String
    notes: String
    config_json: String
    "The step it comes after: an arrow is drawn."
    after_node_id: String
    "The exit of that step. Its first one when left out."
    after_exit: String
    x: Float
    y: Float
  }

  input WorkflowUpdateNodeInput {
    title: String
    notes: String
    "Settings to change; the others stay, unless replace_config is true."
    config_json: String
    replace_config: Boolean
    x: Float
    y: Float
  }

  input WorkflowRunInput {
    workflow_id: ID!
    "The workflow's inputs as a JSON object."
    inputs_json: String
    "TEST reads for real and changes nothing. Default LIVE."
    mode: WorkflowRunMode
  }

  input WorkflowScheduleInput {
    workflow_id: ID!
    name: String
    "Five fields: minute hour day month weekday. 0 9 * * 1 is every Monday at 09:00."
    cron: String!
    "An IANA name such as Asia/Kolkata. The app time zone when left out."
    timezone: String
    enabled: Boolean
    inputs_json: String
    "ISO 8601."
    starts_at: String
    ends_at: String
    "Stop after this many runs. 0 never stops."
    max_runs: Int
  }

  input WorkflowApprovalDecisionInput {
    approve: Boolean!
    "The option, when it asks which."
    choice: String
    note: String
  }

  input WorkflowDecisionReviewInput {
    verdict: WorkflowDecisionVerdict!
    "What should have been done."
    better_choice: String
    "What to do next time. Told to the next decisions."
    lesson: String
    "The lesson is for every workflow."
    everywhere: Boolean
  }

  input WorkflowLessonInput {
    "Leave it out for every workflow."
    workflow_id: ID
    "One step of that workflow."
    node_id: String
    text: String!
    active: Boolean
  }

  input WorkflowRatingInput {
    workflow_id: ID!
    "One run; leave it out to rate the workflow."
    run_id: ID
    stars: Int!
    comment: String
  }

  input WorkflowSettingsInput {
    default_model: String
    allow_agents: Boolean
    max_parallel_runs: Int
    max_runs_per_day: Int
    approval_hours: Int
    retention_days: Int
    notify_approvals_email: Boolean
  }

  input WorkflowSafetyInput {
    always_ask_categories: [String!]!
    blocked_tools: [String!]!
  }

  extend type Query {
    "How workflows do: runs, success, what waits, what runs now, what comes next and what fails."
    workflowDashboard(days: Int): WorkflowDashboard!
    "The workflows with how often each ran, its success rate, rating and effectiveness."
    workflowsTable(query: TableQueryInput): WorkflowTablePage!
    "One workflow: its steps, arrows, inputs and what is wrong with it."
    workflow(id: ID!): Workflow!
    "Every kind of step, its settings and exits, and how values refer to earlier steps. Read it before building a workflow."
    workflowNodeKinds: WorkflowNodeCatalog!
    "The Duncit tools a tool step may run, as you. Search by words, or list a category."
    workflowTools(search: String, category: String, page: Int, page_size: Int): WorkflowToolPage!
    "One tool with its arguments as JSON Schema."
    workflowTool(name: String!): WorkflowTool!
    workflowToolCategories: [WorkflowToolCategory!]!
    "Ready workflows to start from."
    workflowTemplates: [WorkflowTemplate!]!
    "Every saved version of a workflow, newest first."
    workflowVersions(workflow_id: ID!): [WorkflowVersion!]!
    "How often each step ran and how it went."
    workflowNodeStats(workflow_id: ID!): [WorkflowNodeStats!]!
    "The last executions of one step with their input and output."
    workflowNodeExecutions(workflow_id: ID!, node_id: String!, limit: Int): [WorkflowRunStep!]!
    "How effective a workflow is and why: the score, its parts, days, failures and ratings."
    workflowInsights(workflow_id: ID!, days: Int): WorkflowInsights!
    "AI suggestions for a workflow."
    workflowImprovements(workflow_id: ID!): [WorkflowImprovement!]!
    "Every run of every workflow."
    workflowRunsTable(query: TableQueryInput): WorkflowRunTablePage!
    "One run with every step, its input, output, time and failure."
    workflowRun(id: ID!): WorkflowRun!
    "One step with its whole input and output, up to 200,000 characters each."
    workflowRunStep(id: ID!): WorkflowRunStep!
    "What taking a run's changes back would do, newest change first."
    workflowRunRevertPlan(run_id: ID!): [WorkflowUndoStep!]!
    workflowSchedulesTable(query: TableQueryInput): WorkflowScheduleTablePage!
    "The next five moments a cron names. Refused when it fires too often."
    workflowCronPreview(cron: String!, timezone: String): WorkflowCronPreview!
    "What runs are waiting for a person, and what was answered."
    workflowApprovalsTable(query: TableQueryInput): WorkflowApprovalTablePage!
    "Every choice AI made by itself, why, and what a person said about it."
    workflowDecisionsTable(query: TableQueryInput): WorkflowDecisionTablePage!
    workflowLessonsTable(query: TableQueryInput): WorkflowLessonTablePage!
    workflowSettings: WorkflowSettings!
  }

  extend type Mutation {
    "A new draft with only a Start. Then add steps with addWorkflowNode, or draw everything with saveWorkflowGraph."
    createWorkflow(input: WorkflowDetailsInput!, graph: WorkflowGraphInput): Workflow!
    "Its name, description, tags and rules."
    updateWorkflow(id: ID!, input: WorkflowDetailsInput!): Workflow!
    "Replaces the whole drawing, as a new version. Answers with what is wrong with it."
    saveWorkflowGraph(id: ID!, graph: WorkflowGraphInput!, expected_version: Int): Workflow!
    "Adds one step, and the arrow to it."
    addWorkflowNode(workflow_id: ID!, input: WorkflowAddNodeInput!): Workflow!
    "Changes one step's settings, title or place."
    updateWorkflowNode(workflow_id: ID!, node_id: String!, input: WorkflowUpdateNodeInput!): Workflow!
    "Takes one step out. bridge connects what was before it to what was after."
    removeWorkflowNode(workflow_id: ID!, node_id: String!, bridge: Boolean): Workflow!
    "Draws an arrow from one step's exit to another step."
    connectWorkflowNodes(workflow_id: ID!, source: String!, target: String!, exit: String): Workflow!
    disconnectWorkflowNodes(workflow_id: ID!, source: String!, target: String!, exit: String): Workflow!
    "Places the steps neatly."
    tidyWorkflow(workflow_id: ID!): Workflow!
    "ACTIVE lets schedules and other workflows start it. Refused while it has errors."
    setWorkflowStatus(id: ID!, status: WorkflowStatus!): Workflow!
    duplicateWorkflow(id: ID!, name: String): Workflow!
    "Removes a workflow and switches its schedules off. Its runs stay in the history."
    deleteWorkflow(id: ID!): Boolean!
    "Brings a saved version back, as a new version."
    restoreWorkflowVersion(workflow_id: ID!, version: Int!): Workflow!
    "A draft of your own from a ready workflow."
    createWorkflowFromTemplate(key: String!, name: String): Workflow!
    "AI draws a draft from a description in words. It uses AI and costs tokens."
    generateWorkflow(request: String!): Workflow!
    "AI changes a workflow as asked, as a new version. It uses AI and costs tokens."
    reviseWorkflow(id: ID!, request: String!): Workflow!
    "Lets one step change data without asking each time, or takes that back. A person in the console only."
    trustWorkflowStep(workflow_id: ID!, node_id: String!, trusted: Boolean!): Workflow!

    "Starts a workflow. Steps that change data follow its approval rules."
    runWorkflow(input: WorkflowRunInput!): WorkflowRun!
    "Stops the run before its next step, until it is resumed."
    pauseWorkflowRun(id: ID!): WorkflowRun!
    resumeWorkflowRun(id: ID!): WorkflowRun!
    "Ends a run: after the step it is on, or now."
    stopWorkflowRun(id: ID!, mode: WorkflowStopMode): WorkflowRun!
    "Carries a failed or stopped run on: does the failed step again, or skips it. Finished steps are not done again."
    retryWorkflowRun(id: ID!, mode: WorkflowRetryMode): WorkflowRun!
    "Starts a new run with the same inputs."
    rerunWorkflow(run_id: ID!): WorkflowRun!
    "Takes back what a run changed, as you, newest first, where there is an exact way back. Read workflowRunRevertPlan first."
    revertWorkflowRun(id: ID!): WorkflowRun!
    deleteWorkflowRun(id: ID!): Boolean!

    "Runs a workflow by itself at the times a cron names."
    createWorkflowSchedule(input: WorkflowScheduleInput!): WorkflowSchedule!
    updateWorkflowSchedule(id: ID!, input: WorkflowScheduleInput!): WorkflowSchedule!
    setWorkflowScheduleEnabled(id: ID!, enabled: Boolean!): WorkflowSchedule!
    deleteWorkflowSchedule(id: ID!): Boolean!

    "A person's answer to what a run asked. A person in the console only."
    decideWorkflowApproval(id: ID!, input: WorkflowApprovalDecisionInput!): WorkflowApproval!
    "Says whether an AI decision was right, what should have been done, and what to do next time."
    reviewWorkflowDecision(id: ID!, input: WorkflowDecisionReviewInput!): WorkflowDecision!
    createWorkflowLesson(input: WorkflowLessonInput!): WorkflowLesson!
    updateWorkflowLesson(id: ID!, input: WorkflowLessonInput!): WorkflowLesson!
    deleteWorkflowLesson(id: ID!): Boolean!

    "1 to 5 stars for a run or a workflow. Rating again replaces yours."
    rateWorkflow(input: WorkflowRatingInput!): WorkflowRating!
    "AI suggests improvements from how the workflow really ran. It uses AI and costs tokens, and changes nothing."
    improveWorkflow(workflow_id: ID!): [WorkflowImprovement!]!
    setWorkflowImprovementStatus(id: ID!, status: WorkflowImprovementStatus!): WorkflowImprovement!

    updateWorkflowSettings(input: WorkflowSettingsInput!): WorkflowSettings!
    "What always waits for a person, and what no workflow may use. A person in the console only."
    updateWorkflowSafety(input: WorkflowSafetyInput!): WorkflowSettings!
    "The kill switch: no workflow starts and every run stops at its next step."
    pauseAllWorkflows: WorkflowSettings!
    "Lifts the kill switch; the runs it paused carry on."
    resumeAllWorkflows: WorkflowSettings!
  }
`;
