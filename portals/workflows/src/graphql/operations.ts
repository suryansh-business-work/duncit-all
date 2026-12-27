import { gql } from '@apollo/client';

/** Everything the Workflows console asks the API. */

export const WORKFLOW_FIELDS = gql`
  fragment WorkflowFields on Workflow {
    id
    name
    description
    tags
    status
    source
    version
    nodes {
      id
      kind
      title
      notes
      config_json
      x
      y
      exits
      tool
    }
    edges {
      id
      source
      source_handle
      target
    }
    inputs {
      key
      label
      type
      required
      default_value
      help
      options
    }
    issues {
      node_id
      field
      level
      message
    }
    approval_mode
    concurrency
    max_minutes
    notify_on_failure
    trusted_steps {
      node_id
      tool
      by_name
      at
    }
    owner_name
    run_count
  }
`;

const RUN_ROW_FIELDS = gql`
  fragment RunRowFields on WorkflowRunRow {
    id
    workflow_id
    workflow_name
    status
    mode
    trigger
    started_by_name
    message
    error_message
    no_output
    wait_kind
    resume_at
    control
    active_ms
    tokens_used
    tool_calls
    changes
    revert_status
    created_at
    finished_at
  }
`;

const STEP_FIELDS = gql`
  fragment StepFields on WorkflowRunStep {
    id
    key
    node_id
    kind
    title
    parent_key
    status
    attempts
    exit
    input_json
    output_json
    output_cut
    no_output
    error_code
    error_message
    tool
    risk
    reason
    changed
    simulated
    tokens_used
    child_run_id
    revert {
      status
      tool
      message
    }
    started_at
    finished_at
    duration_ms
  }
`;

export const RUN_FIELDS = gql`
  fragment RunFields on WorkflowRun {
    id
    workflow_id
    workflow_name
    version
    status
    mode
    trigger
    started_by_name
    run_as_name
    parent_run_id
    inputs_json
    output_json
    output_cut
    no_output
    message
    error_code
    error_message
    error_node_id
    wait_kind
    resume_at
    control
    active_ms
    tokens_used
    tool_calls
    changes
    revert_status
    reverted_by_name
    created_at
    finished_at
    my_rating
    nodes {
      id
      kind
      title
      notes
      config_json
      x
      y
      exits
      tool
    }
    edges {
      id
      source
      source_handle
      target
    }
    steps {
      ...StepFields
    }
  }
  ${STEP_FIELDS}
`;

const SCHEDULE_FIELDS = gql`
  fragment ScheduleFields on WorkflowSchedule {
    id
    workflow_id
    workflow_name
    workflow_status
    name
    cron
    timezone
    enabled
    inputs_json
    starts_at
    ends_at
    max_runs
    run_count
    next_run_at
    last_run_at
    last_run_id
    last_note
  }
`;

const APPROVAL_FIELDS = gql`
  fragment ApprovalFields on WorkflowApproval {
    id
    run_id
    workflow_id
    workflow_name
    kind
    title
    message
    tool
    risk
    args_json
    options {
      key
      label
    }
    choice
    status
    expires_at
    decided_by_name
    decided_at
    note
    created_at
  }
`;

const TOTALS = gql`
  fragment TotalsFields on WorkflowTotals {
    runs
    succeeded
    failed
    stopped
    no_output
    tokens_used
    changes
    tool_calls
    success_rate
    average_ms
  }
`;

const DAYS = gql`
  fragment DayFields on WorkflowDay {
    date
    runs
    succeeded
    failed
    stopped
    no_output
    average_ms
  }
`;

const SETTINGS_FIELDS = gql`
  fragment SettingsFields on WorkflowSettings {
    paused
    paused_by_name
    paused_at
    default_model
    allow_agents
    max_parallel_runs
    max_runs_per_day
    approval_hours
    retention_days
    notify_approvals_email
    always_ask_categories
    blocked_tools
  }
`;

export const DASHBOARD = gql`
  query WorkflowDashboard($days: Int) {
    workflowDashboard(days: $days) {
      totals {
        ...TotalsFields
      }
      decisions {
        total
        correct
        wrong
        pending
        accuracy
      }
      workflows_total
      workflows_active
      schedules_active
      approvals_waiting
      by_day {
        ...DayFields
      }
      top_workflows {
        workflow_id
        name
        runs
        failed
        no_output
        success_rate
      }
      failure_causes {
        code
        count
        message
      }
      waiting {
        ...ApprovalFields
      }
      running {
        ...RunRowFields
      }
      upcoming {
        ...ScheduleFields
      }
      paused
    }
  }
  ${TOTALS}
  ${DAYS}
  ${APPROVAL_FIELDS}
  ${RUN_ROW_FIELDS}
  ${SCHEDULE_FIELDS}
`;

export const WORKFLOWS_TABLE = gql`
  query WorkflowsTable($query: TableQueryInput) {
    workflowsTable(query: $query) {
      rows {
        id
        name
        description
        tags
        status
        source
        approval_mode
        owner_name
        run_count
        no_output_count
        success_rate
        average_ms
        rating
        rating_count
        effectiveness
        last_run_at
        last_status
        next_run_at
        updated_at
      }
      total
      page
      page_size
    }
  }
`;

export const WORKFLOW = gql`
  query Workflow($id: ID!) {
    workflow(id: $id) {
      ...WorkflowFields
    }
  }
  ${WORKFLOW_FIELDS}
`;

export const NODE_KINDS = gql`
  query WorkflowNodeKinds {
    workflowNodeKinds {
      kinds {
        kind
        group
        label
        description
        exits
        fields {
          name
          type
          required
          template
          options
          min
          max
          default_json
          help
        }
      }
      rule_operators
      pipes
    }
  }
`;

export const TOOLS = gql`
  query WorkflowTools($search: String, $category: String, $page_size: Int) {
    workflowTools(search: $search, category: $category, page_size: $page_size) {
      tools {
        name
        title
        category
        risk
        summary
        risky
        always_asks
      }
      total
    }
  }
`;

export const TOOL = gql`
  query WorkflowTool($name: String!) {
    workflowTool(name: $name) {
      name
      title
      category
      risk
      summary
      risky
      always_asks
      parameters_json
    }
  }
`;

export const TOOL_CATEGORIES = gql`
  query WorkflowToolCategories {
    workflowToolCategories {
      key
      label
      count
    }
  }
`;

export const TEMPLATES = gql`
  query WorkflowTemplates {
    workflowTemplates {
      key
      name
      description
      area
      node_count
    }
  }
`;

export const VERSIONS = gql`
  query WorkflowVersions($workflow_id: ID!) {
    workflowVersions(workflow_id: $workflow_id) {
      id
      version
      note
      node_count
      created_by_name
      created_at
    }
  }
`;

export const NODE_STATS = gql`
  query WorkflowNodeStats($workflow_id: ID!) {
    workflowNodeStats(workflow_id: $workflow_id) {
      node_id
      executions
      succeeded
      failed
      waiting
      no_output
      changes
      tokens_used
      success_rate
      average_ms
      max_ms
      last_at
      last_status
      last_error
    }
  }
`;

export const NODE_EXECUTIONS = gql`
  query WorkflowNodeExecutions($workflow_id: ID!, $node_id: String!, $limit: Int) {
    workflowNodeExecutions(workflow_id: $workflow_id, node_id: $node_id, limit: $limit) {
      ...StepFields
    }
  }
  ${STEP_FIELDS}
`;

export const INSIGHTS = gql`
  query WorkflowInsights($workflow_id: ID!, $days: Int) {
    workflowInsights(workflow_id: $workflow_id, days: $days) {
      totals {
        ...TotalsFields
      }
      score
      parts {
        success_rate
        useful_rate
        rating
        decision_accuracy
      }
      rating
      rating_count
      decisions {
        total
        correct
        wrong
        pending
        accuracy
      }
      approvals_approved
      approvals_rejected
      by_day {
        ...DayFields
      }
      failure_causes {
        code
        count
        message
      }
      ratings {
        id
        user_name
        stars
        comment
        created_at
      }
    }
    workflowImprovements(workflow_id: $workflow_id) {
      id
      title
      detail
      impact
      node_ids
      status
      created_at
    }
  }
  ${TOTALS}
  ${DAYS}
`;

export const RUNS_TABLE = gql`
  query WorkflowRunsTable($query: TableQueryInput) {
    workflowRunsTable(query: $query) {
      rows {
        ...RunRowFields
      }
      total
      page
      page_size
    }
  }
  ${RUN_ROW_FIELDS}
`;

export const RUN = gql`
  query WorkflowRun($id: ID!) {
    workflowRun(id: $id) {
      ...RunFields
    }
  }
  ${RUN_FIELDS}
`;

export const RUN_STEP = gql`
  query WorkflowRunStep($id: ID!) {
    workflowRunStep(id: $id) {
      id
      input_json
      output_json
      output_cut
    }
  }
`;

export const REVERT_PLAN = gql`
  query WorkflowRunRevertPlan($run_id: ID!) {
    workflowRunRevertPlan(run_id: $run_id) {
      step_id
      title
      tool
      possible
      undo_tool
      message
    }
  }
`;

export const SCHEDULES_TABLE = gql`
  query WorkflowSchedulesTable($query: TableQueryInput) {
    workflowSchedulesTable(query: $query) {
      rows {
        ...ScheduleFields
      }
      total
      page
      page_size
    }
  }
  ${SCHEDULE_FIELDS}
`;

export const CRON_PREVIEW = gql`
  query WorkflowCronPreview($cron: String!, $timezone: String) {
    workflowCronPreview(cron: $cron, timezone: $timezone) {
      timezone
      next
    }
  }
`;

export const APPROVALS_TABLE = gql`
  query WorkflowApprovalsTable($query: TableQueryInput) {
    workflowApprovalsTable(query: $query) {
      rows {
        ...ApprovalFields
      }
      total
      page
      page_size
    }
  }
  ${APPROVAL_FIELDS}
`;

export const DECISIONS_TABLE = gql`
  query WorkflowDecisionsTable($query: TableQueryInput) {
    workflowDecisionsTable(query: $query) {
      rows {
        id
        run_id
        workflow_id
        workflow_name
        node_id
        kind
        question
        options
        choice
        choice_label
        reasoning
        confidence
        made_by
        model
        mode
        verdict
        better_choice
        lesson
        reviewed_by_name
        created_at
      }
      total
      page
      page_size
    }
  }
`;

export const LESSONS_TABLE = gql`
  query WorkflowLessonsTable($query: TableQueryInput) {
    workflowLessonsTable(query: $query) {
      rows {
        id
        workflow_id
        workflow_name
        node_id
        text
        active
        used_count
        created_by_name
        updated_at
      }
      total
      page
      page_size
    }
  }
`;

export const SETTINGS = gql`
  query WorkflowSettings {
    workflowSettings {
      ...SettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const CREATE_WORKFLOW = gql`
  mutation CreateWorkflow($input: WorkflowDetailsInput!) {
    createWorkflow(input: $input) {
      id
    }
  }
`;

export const UPDATE_WORKFLOW = gql`
  mutation UpdateWorkflow($id: ID!, $input: WorkflowDetailsInput!) {
    updateWorkflow(id: $id, input: $input) {
      ...WorkflowFields
    }
  }
  ${WORKFLOW_FIELDS}
`;

export const SAVE_GRAPH = gql`
  mutation SaveWorkflowGraph($id: ID!, $graph: WorkflowGraphInput!, $expected_version: Int) {
    saveWorkflowGraph(id: $id, graph: $graph, expected_version: $expected_version) {
      ...WorkflowFields
    }
  }
  ${WORKFLOW_FIELDS}
`;

export const TIDY = gql`
  mutation TidyWorkflow($workflow_id: ID!) {
    tidyWorkflow(workflow_id: $workflow_id) {
      ...WorkflowFields
    }
  }
  ${WORKFLOW_FIELDS}
`;

export const SET_STATUS = gql`
  mutation SetWorkflowStatus($id: ID!, $status: WorkflowStatus!) {
    setWorkflowStatus(id: $id, status: $status) {
      ...WorkflowFields
    }
  }
  ${WORKFLOW_FIELDS}
`;

export const DUPLICATE = gql`
  mutation DuplicateWorkflow($id: ID!) {
    duplicateWorkflow(id: $id) {
      id
    }
  }
`;

export const DELETE_WORKFLOW = gql`
  mutation DeleteWorkflow($id: ID!) {
    deleteWorkflow(id: $id)
  }
`;

export const RESTORE_VERSION = gql`
  mutation RestoreWorkflowVersion($workflow_id: ID!, $version: Int!) {
    restoreWorkflowVersion(workflow_id: $workflow_id, version: $version) {
      ...WorkflowFields
    }
  }
  ${WORKFLOW_FIELDS}
`;

export const FROM_TEMPLATE = gql`
  mutation CreateWorkflowFromTemplate($key: String!) {
    createWorkflowFromTemplate(key: $key) {
      id
    }
  }
`;

export const GENERATE = gql`
  mutation GenerateWorkflow($request: String!) {
    generateWorkflow(request: $request) {
      id
    }
  }
`;

export const REVISE = gql`
  mutation ReviseWorkflow($id: ID!, $request: String!) {
    reviseWorkflow(id: $id, request: $request) {
      ...WorkflowFields
    }
  }
  ${WORKFLOW_FIELDS}
`;

export const TRUST_STEP = gql`
  mutation TrustWorkflowStep($workflow_id: ID!, $node_id: String!, $trusted: Boolean!) {
    trustWorkflowStep(workflow_id: $workflow_id, node_id: $node_id, trusted: $trusted) {
      ...WorkflowFields
    }
  }
  ${WORKFLOW_FIELDS}
`;

export const RUN_WORKFLOW = gql`
  mutation RunWorkflow($input: WorkflowRunInput!) {
    runWorkflow(input: $input) {
      id
    }
  }
`;

export const PAUSE_RUN = gql`
  mutation PauseWorkflowRun($id: ID!) {
    pauseWorkflowRun(id: $id) {
      ...RunFields
    }
  }
  ${RUN_FIELDS}
`;

export const RESUME_RUN = gql`
  mutation ResumeWorkflowRun($id: ID!) {
    resumeWorkflowRun(id: $id) {
      ...RunFields
    }
  }
  ${RUN_FIELDS}
`;

export const STOP_RUN = gql`
  mutation StopWorkflowRun($id: ID!, $mode: WorkflowStopMode) {
    stopWorkflowRun(id: $id, mode: $mode) {
      ...RunFields
    }
  }
  ${RUN_FIELDS}
`;

export const RETRY_RUN = gql`
  mutation RetryWorkflowRun($id: ID!, $mode: WorkflowRetryMode) {
    retryWorkflowRun(id: $id, mode: $mode) {
      ...RunFields
    }
  }
  ${RUN_FIELDS}
`;

export const RERUN = gql`
  mutation RerunWorkflow($run_id: ID!) {
    rerunWorkflow(run_id: $run_id) {
      id
    }
  }
`;

export const REVERT_RUN = gql`
  mutation RevertWorkflowRun($id: ID!) {
    revertWorkflowRun(id: $id) {
      ...RunFields
    }
  }
  ${RUN_FIELDS}
`;

export const DELETE_RUN = gql`
  mutation DeleteWorkflowRun($id: ID!) {
    deleteWorkflowRun(id: $id)
  }
`;

export const CREATE_SCHEDULE = gql`
  mutation CreateWorkflowSchedule($input: WorkflowScheduleInput!) {
    createWorkflowSchedule(input: $input) {
      ...ScheduleFields
    }
  }
  ${SCHEDULE_FIELDS}
`;

export const UPDATE_SCHEDULE = gql`
  mutation UpdateWorkflowSchedule($id: ID!, $input: WorkflowScheduleInput!) {
    updateWorkflowSchedule(id: $id, input: $input) {
      ...ScheduleFields
    }
  }
  ${SCHEDULE_FIELDS}
`;

export const ENABLE_SCHEDULE = gql`
  mutation SetWorkflowScheduleEnabled($id: ID!, $enabled: Boolean!) {
    setWorkflowScheduleEnabled(id: $id, enabled: $enabled) {
      ...ScheduleFields
    }
  }
  ${SCHEDULE_FIELDS}
`;

export const DELETE_SCHEDULE = gql`
  mutation DeleteWorkflowSchedule($id: ID!) {
    deleteWorkflowSchedule(id: $id)
  }
`;

export const DECIDE_APPROVAL = gql`
  mutation DecideWorkflowApproval($id: ID!, $input: WorkflowApprovalDecisionInput!) {
    decideWorkflowApproval(id: $id, input: $input) {
      ...ApprovalFields
    }
  }
  ${APPROVAL_FIELDS}
`;

export const REVIEW_DECISION = gql`
  mutation ReviewWorkflowDecision($id: ID!, $input: WorkflowDecisionReviewInput!) {
    reviewWorkflowDecision(id: $id, input: $input) {
      id
      verdict
      better_choice
      lesson
      reviewed_by_name
    }
  }
`;

export const CREATE_LESSON = gql`
  mutation CreateWorkflowLesson($input: WorkflowLessonInput!) {
    createWorkflowLesson(input: $input) {
      id
    }
  }
`;

export const UPDATE_LESSON = gql`
  mutation UpdateWorkflowLesson($id: ID!, $input: WorkflowLessonInput!) {
    updateWorkflowLesson(id: $id, input: $input) {
      id
      text
      active
    }
  }
`;

export const DELETE_LESSON = gql`
  mutation DeleteWorkflowLesson($id: ID!) {
    deleteWorkflowLesson(id: $id)
  }
`;

export const RATE = gql`
  mutation RateWorkflow($input: WorkflowRatingInput!) {
    rateWorkflow(input: $input) {
      id
      stars
    }
  }
`;

export const IMPROVE = gql`
  mutation ImproveWorkflow($workflow_id: ID!) {
    improveWorkflow(workflow_id: $workflow_id) {
      id
    }
  }
`;

export const SET_IMPROVEMENT = gql`
  mutation SetWorkflowImprovementStatus($id: ID!, $status: WorkflowImprovementStatus!) {
    setWorkflowImprovementStatus(id: $id, status: $status) {
      id
      status
    }
  }
`;

export const UPDATE_SETTINGS = gql`
  mutation UpdateWorkflowSettings($input: WorkflowSettingsInput!) {
    updateWorkflowSettings(input: $input) {
      ...SettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const UPDATE_SAFETY = gql`
  mutation UpdateWorkflowSafety($input: WorkflowSafetyInput!) {
    updateWorkflowSafety(input: $input) {
      ...SettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const PAUSE_ALL = gql`
  mutation PauseAllWorkflows {
    pauseAllWorkflows {
      ...SettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;

export const RESUME_ALL = gql`
  mutation ResumeAllWorkflows {
    resumeAllWorkflows {
      ...SettingsFields
    }
  }
  ${SETTINGS_FIELDS}
`;
