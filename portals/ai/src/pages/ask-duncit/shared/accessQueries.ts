import { gql } from '@apollo/client';

/** Ask Duncit Logs, User Access, Prompt Injection and Prompt Context — reads and writes. */

const TURN_ROW = gql`
  fragment AiAskDuncitTurnRow on AskDuncitTurnRow {
    id
    conversation_id
    user_id
    user_name
    role_key
    surface
    question
    answer
    outcome
    tools
    confidence
    feedback_rating
    model
    tokens
    cost_usd
    latency_ms
    first_token_ms
    created_at
  }
`;

export const ASK_DUNCIT_TURN_TABLE = gql`
  query AiAskDuncitTurnTable($query: TableQueryInput, $outcome: AskDuncitTurnOutcome, $userId: ID) {
    askDuncitTurnTable(query: $query, outcome: $outcome, user_id: $userId) {
      rows {
        ...AiAskDuncitTurnRow
      }
      total
      page
      page_size
    }
  }
  ${TURN_ROW}
`;

export const ASK_DUNCIT_TURN = gql`
  query AiAskDuncitTurn($id: ID!) {
    askDuncitTurn(id: $id) {
      turn {
        ...AiAskDuncitTurnRow
        locale
        page_route
        error_code
      }
      answer
      eval_reason
      feedback_comment
      prompt_tokens
      completion_tokens
      knowledge
      attachments
      tool_calls {
        name
        title
        risk
        status
        duration_ms
        error_code
      }
      trace_context {
        key
        chars
      }
      trace_searches {
        query
        found
      }
      tools_available
      rounds
      actions {
        id
        tool_title
        risk
        status
        args_preview
        error_message
      }
      events {
        id
        type
        status
        violation_kind
        tool
        error_message
        created_at
      }
    }
  }
  ${TURN_ROW}
`;

/** The few numbers above the logs. */
export const ASK_DUNCIT_LOG_TOTALS = gql`
  query AiAskDuncitLogTotals($days: Int) {
    askDuncitDashboard(days: $days) {
      days
      messages
      resolution_rate
      avg_response_ms
      tool_calls
      violations
      out_of_context
    }
  }
`;

const USER_ROW = gql`
  fragment AiAskDuncitUserRow on AskDuncitUserRow {
    id
    user_id
    user_name
    role_key
    state
    access
    allowed_categories
    approve_all_writes
    messages_per_minute
    messages_per_day
    tokens_per_day
    model
    disabled_features
    instructions
    note
    expires_at
    customized
    suspended_until
    messages
    violations
    last_used_at
  }
`;

export const ASK_DUNCIT_USERS_TABLE = gql`
  query AiAskDuncitUsersTable($query: TableQueryInput) {
    askDuncitUsersTable(query: $query) {
      rows {
        ...AiAskDuncitUserRow
      }
      total
      page
      page_size
    }
  }
  ${USER_ROW}
`;

export const ASK_DUNCIT_USER = gql`
  query AiAskDuncitUser($userId: ID!) {
    askDuncitUser(user_id: $userId) {
      user {
        ...AiAskDuncitUserRow
      }
      username
      account_roles
      held_roles
      active_role
      messages_today
      messages_per_day
      tools_allowed
      tools_needing_approval
      tools_total
    }
  }
  ${USER_ROW}
`;

export const ASK_DUNCIT_USER_TOOL_TABLE = gql`
  query AiAskDuncitUserToolTable($userId: ID!, $query: TableQueryInput) {
    askDuncitUserToolTable(user_id: $userId, query: $query) {
      rows {
        name
        title
        summary
        category_label
        risk
        built_in
        standing
        approval_required
        override
      }
      total
      page
      page_size
    }
  }
`;

export const ASK_DUNCIT_PEOPLE = gql`
  query AiAskDuncitPeople($search: String!) {
    askDuncitPeople(search: $search) {
      id
      name
      username
    }
  }
`;

export const ASK_DUNCIT_TOOL_SUMMARY = gql`
  query AiAskDuncitToolSummary($role: AskDuncitRoleKey!) {
    askDuncitToolSummary(role: $role) {
      total
      allowed
      reads
      changes
      needs_approval
      blocked
    }
  }
`;

export const ASK_DUNCIT_GUARD = gql`
  query AiAskDuncitGuard {
    askDuncitSettings {
      guard {
        strictness
        block_escalation
        flagged_content
        block_external_links
        blocked_phrases
        auto_suspend
        suspend_after
        suspend_window_minutes
        suspend_hours
      }
    }
    askDuncitGuardRules {
      id
      label
      blocking
      locked
    }
  }
`;

export const ASK_DUNCIT_GUARD_TEST = gql`
  query AiAskDuncitGuardTest($text: String!) {
    askDuncitGuardTest(text: $text) {
      blocked
      escalation
      rules
    }
  }
`;

export const ASK_DUNCIT_CONTEXT = gql`
  query AiAskDuncitContext {
    askDuncitSettings {
      context {
        account_snapshot
        upcoming_bookings
        selected_city
        current_page
        app_guide
        faqs
        custom_blocks
        likely_tools
        likely_tool_count
        knowledge_passages
        max_context_chars
      }
    }
  }
`;

export const ASK_DUNCIT_CONTEXT_BLOCKS_TABLE = gql`
  query AiAskDuncitContextBlocksTable($query: TableQueryInput) {
    askDuncitContextBlocksTable(query: $query) {
      rows {
        id
        title
        body
        enabled
        priority
        audience_roles
        user_ids
        surfaces
        entity_types
        starts_at
        ends_at
        used
        updated_at
      }
      total
      page
      page_size
    }
  }
`;

export const ASK_DUNCIT_PROMPT_PREVIEW = gql`
  query AiAskDuncitPromptPreview($role: AskDuncitRoleKey!, $question: String, $entityType: String) {
    askDuncitPromptPreview(role: $role, question: $question, entity_type: $entityType) {
      key
      source
      enabled
      chars
      content
    }
  }
`;

export const UPDATE_ASK_DUNCIT_GUARD = gql`
  mutation AiUpdateAskDuncitGuard($input: AskDuncitGuardInput!) {
    updateAskDuncitGuard(input: $input) {
      updated_at
    }
  }
`;

export const UPDATE_ASK_DUNCIT_CONTEXT = gql`
  mutation AiUpdateAskDuncitContext($input: AskDuncitContextSourcesInput!) {
    updateAskDuncitContext(input: $input) {
      updated_at
    }
  }
`;

export const CREATE_ASK_DUNCIT_CONTEXT_BLOCK = gql`
  mutation AiCreateAskDuncitContextBlock($input: AskDuncitContextBlockInput!) {
    createAskDuncitContextBlock(input: $input) {
      id
    }
  }
`;

export const UPDATE_ASK_DUNCIT_CONTEXT_BLOCK = gql`
  mutation AiUpdateAskDuncitContextBlock($id: ID!, $input: AskDuncitContextBlockInput!) {
    updateAskDuncitContextBlock(id: $id, input: $input) {
      id
    }
  }
`;

export const DELETE_ASK_DUNCIT_CONTEXT_BLOCK = gql`
  mutation AiDeleteAskDuncitContextBlock($id: ID!) {
    deleteAskDuncitContextBlock(id: $id)
  }
`;

export const UPDATE_ASK_DUNCIT_USER_ACCESS = gql`
  mutation AiUpdateAskDuncitUserAccess($userId: ID!, $input: AskDuncitUserAccessInput!) {
    updateAskDuncitUserAccess(user_id: $userId, input: $input) {
      ...AiAskDuncitUserRow
    }
  }
  ${USER_ROW}
`;

export const RESET_ASK_DUNCIT_USER_ACCESS = gql`
  mutation AiResetAskDuncitUserAccess($userId: ID!) {
    resetAskDuncitUserAccess(user_id: $userId) {
      ...AiAskDuncitUserRow
    }
  }
  ${USER_ROW}
`;

export const SET_ASK_DUNCIT_USER_TOOL_ACCESS = gql`
  mutation AiSetAskDuncitUserToolAccess($userId: ID!, $tool: String!, $access: AskDuncitToolAccess!) {
    setAskDuncitUserToolAccess(user_id: $userId, tool: $tool, access: $access) {
      id
      state
    }
  }
`;
