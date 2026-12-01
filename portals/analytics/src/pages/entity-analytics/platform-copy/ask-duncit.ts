import type { PageCopy } from './types';

/** Ask Duncit, the assistant in the apps and consoles. Tools are named by the data; everything else here. */
export const ASK_DUNCIT_COPY: PageCopy = {
  kpis: {
    ask_conversations: { title: 'analytics.kpi.askConversations', hint: 'analytics.kpi.askConversationsHint' },
    ask_messages: { title: 'analytics.kpi.askMessages', hint: 'analytics.kpi.askMessagesHint' },
    ask_people: { title: 'analytics.kpi.askPeople', hint: 'analytics.kpi.askPeopleHint' },
    ask_resolution_rate: { title: 'analytics.kpi.askResolutionRate', hint: 'analytics.kpi.askResolutionRateHint' },
    ask_satisfaction: { title: 'analytics.kpi.askSatisfaction', hint: 'analytics.kpi.askSatisfactionHint' },
    ask_response_time: { title: 'analytics.kpi.askResponseTime', hint: 'analytics.kpi.askResponseTimeHint' },
    ask_tool_calls: { title: 'analytics.kpi.askToolCalls', hint: 'analytics.kpi.askToolCallsHint' },
    ask_actions_done: { title: 'analytics.kpi.askActionsDone', hint: 'analytics.kpi.askActionsDoneHint' },
    ask_out_of_context: { title: 'analytics.kpi.askOutOfContext', hint: 'analytics.kpi.askOutOfContextHint' },
    ask_violations: { title: 'analytics.kpi.askViolations', hint: 'analytics.kpi.askViolationsHint' },
    ask_handovers: { title: 'analytics.kpi.askHandovers', hint: 'analytics.kpi.askHandoversHint' },
    ask_cost: { title: 'analytics.kpi.askCost', hint: 'analytics.kpi.askCostHint' },
  },
  trends: {
    ask_activity: { title: 'analytics.trend.askActivity', hint: 'analytics.trend.askActivityHint' },
    ask_problems: { title: 'analytics.trend.askProblems', hint: 'analytics.trend.askProblemsHint' },
    ask_cost: { title: 'analytics.trend.askCost', hint: 'analytics.trend.askCostHint' },
  },
  series: {
    ask_errors: 'analytics.series.askErrors',
  },
  breakdowns: {
    ask_by_surface: 'analytics.breakdown.askBySurface',
    ask_by_role: 'analytics.breakdown.askByRole',
    ask_tool_results: 'analytics.breakdown.askToolResults',
    ask_actions: 'analytics.breakdown.askActions',
    ask_violation_kinds: 'analytics.breakdown.askViolationKinds',
    ask_feedback: 'analytics.breakdown.askFeedback',
  },
  slices: {
    ask_by_surface: {
      MWEB: 'analytics.slice.askMweb',
      NATIVE: 'analytics.slice.askNative',
      PORTAL: 'analytics.slice.askPortal',
    },
    ask_by_role: {
      MEMBER: 'analytics.slice.askMember',
      HOST: 'analytics.slice.askHost',
      VENUE_OWNER: 'analytics.slice.askVenueOwner',
      CLUB_ADMIN: 'analytics.slice.askClubAdmin',
      REGIONAL_CLUB_ADMIN: 'analytics.slice.askRegionalClubAdmin',
      ECOMM_BRAND: 'analytics.slice.askEcommBrand',
      FREELANCER: 'analytics.slice.askFreelancer',
      STAFF: 'analytics.slice.askStaff',
      SUPER_ADMIN: 'analytics.slice.askSuperAdmin',
    },
    ask_tool_results: {
      OK: 'analytics.slice.askToolOk',
      FAILED: 'analytics.slice.askToolFailed',
      BLOCKED: 'analytics.slice.askToolBlocked',
      DENIED: 'analytics.slice.askToolDenied',
    },
    ask_actions: {
      PENDING: 'analytics.slice.askActionPending',
      APPROVED: 'analytics.slice.askActionApproved',
      EXECUTING: 'analytics.slice.askActionExecuting',
      EXECUTED: 'analytics.slice.askActionExecuted',
      FAILED: 'analytics.slice.askActionFailed',
      REJECTED: 'analytics.slice.askActionRejected',
      EXPIRED: 'analytics.slice.askActionExpired',
      ROLLED_BACK: 'analytics.slice.askActionRolledBack',
    },
    ask_violation_kinds: {
      PROMPT_INJECTION: 'analytics.slice.askPromptInjection',
      FILE_INJECTION: 'analytics.slice.askFileInjection',
      TOOL_OUTPUT_INJECTION: 'analytics.slice.askToolOutputInjection',
      UNAUTHORIZED_TOOL: 'analytics.slice.askUnauthorizedTool',
      UNAUTHORIZED_ACCESS: 'analytics.slice.askUnauthorizedAccess',
      PRIVILEGE_ESCALATION: 'analytics.slice.askPrivilegeEscalation',
      RATE_LIMIT: 'analytics.slice.askRateLimit',
      QUOTA_EXCEEDED: 'analytics.slice.askQuotaExceeded',
    },
    ask_feedback: {
      UP: 'analytics.slice.askThumbsUp',
      DOWN: 'analytics.slice.askThumbsDown',
    },
  },
  leaderboards: {
    ask_top_tools: {
      title: 'analytics.leaderboard.askTopTools',
      hint: 'analytics.leaderboard.askTopToolsHint',
      name: 'analytics.leaderboard.askTool',
      empty: 'analytics.page.noData',
    },
  },
  columns: {
    ask_tool_uses: 'analytics.leaderboard.askToolUses',
    ask_tool_people: 'analytics.leaderboard.askToolPeople',
    ask_tool_failed: 'analytics.leaderboard.askToolFailed',
    ask_tool_failure_rate: 'analytics.leaderboard.askToolFailureRate',
    ask_tool_time: 'analytics.leaderboard.askToolTime',
  },
};
