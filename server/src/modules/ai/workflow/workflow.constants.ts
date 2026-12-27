/**
 * Duncit Workflows: shared constants. Free of imports so models, the engine,
 * the GraphQL layer and the tests can all read them without cycles.
 */

export const WORKFLOWS_MANAGER = 'WORKFLOWS_MANAGER';
/** Who builds, runs and decides. SUPER_ADMIN always passes. */
export const WORKFLOW_ROLES: readonly string[] = ['SUPER_ADMIN', WORKFLOWS_MANAGER];

export const WORKFLOWS_PORTAL_KEY = 'workflows';
/** The MCP category, and the connector, the console's operations are served under. */
export const WORKFLOWS_CATEGORY = 'workflows';
/** How a run's tool calls are labelled in the MCP activity log. */
export const WORKFLOW_CLIENT_NAME = 'Duncit Workflows';

export const WORKFLOW_STATUSES = ['DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED'] as const;
export type WorkflowStatus = (typeof WORKFLOW_STATUSES)[number];

/** How a workflow came to be. */
export const WORKFLOW_SOURCES = ['PORTAL', 'MCP', 'AI', 'TEMPLATE', 'COPY'] as const;
export type WorkflowSource = (typeof WORKFLOW_SOURCES)[number];

/**
 * When a step that changes data waits for a person.
 *  ALWAYS   every change.
 *  RISKY    what removes, pays, approves or reaches somebody outside Duncit.
 *  TRUSTED  only what the safety settings always hold back.
 */
export const APPROVAL_MODES = ['ALWAYS', 'RISKY', 'TRUSTED'] as const;
export type ApprovalMode = (typeof APPROVAL_MODES)[number];

/** What happens when a workflow is started while a run of it is still going. */
export const CONCURRENCY_MODES = ['SKIP', 'QUEUE', 'ALLOW'] as const;
export type ConcurrencyMode = (typeof CONCURRENCY_MODES)[number];

export const RUN_STATUSES = ['QUEUED', 'RUNNING', 'PAUSED', 'WAITING', 'SUCCEEDED', 'FAILED', 'STOPPED', 'SKIPPED'] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
/** A run that has not ended. */
export const ACTIVE_RUN_STATUSES: readonly RunStatus[] = ['QUEUED', 'RUNNING', 'PAUSED', 'WAITING'];
export const ENDED_RUN_STATUSES: readonly RunStatus[] = ['SUCCEEDED', 'FAILED', 'STOPPED', 'SKIPPED'];

/** TEST runs read for real and never change anything. */
export const RUN_MODES = ['LIVE', 'TEST'] as const;
export type RunMode = (typeof RUN_MODES)[number];

export const RUN_TRIGGERS = ['MANUAL', 'SCHEDULE', 'MCP', 'SUBFLOW', 'RERUN', 'EVENT'] as const;
export type RunTrigger = (typeof RUN_TRIGGERS)[number];

/** What can start a workflow by itself when it comes in. */
export const EVENT_SOURCES = ['WHATSAPP_MESSAGE', 'SOCIAL_COMMENT', 'SOCIAL_DM'] as const;
export type EventSource = (typeof EVENT_SOURCES)[number];

export const RUN_CONTROLS = ['NONE', 'PAUSE', 'STOP', 'CANCEL'] as const;
export type RunControl = (typeof RUN_CONTROLS)[number];

export const REVERT_STATUSES = ['NONE', 'REVERTED', 'PARTIAL', 'FAILED'] as const;
export type RevertStatus = (typeof REVERT_STATUSES)[number];

export const STEP_STATUSES = ['RUNNING', 'WAITING', 'SUCCEEDED', 'FAILED', 'SKIPPED', 'INTERRUPTED'] as const;
export type StepStatus = (typeof STEP_STATUSES)[number];

export const APPROVAL_KINDS = ['STEP', 'CHANGE', 'DECISION'] as const;
export type ApprovalKind = (typeof APPROVAL_KINDS)[number];
export const APPROVAL_STATUSES = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED'] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const DECISION_KINDS = ['DECISION', 'AGENT_ACTION'] as const;
export type DecisionKind = (typeof DECISION_KINDS)[number];
export const DECISION_VERDICTS = ['PENDING', 'CORRECT', 'WRONG'] as const;
export type DecisionVerdict = (typeof DECISION_VERDICTS)[number];
export const DECISION_MAKERS = ['AI', 'PERSON', 'FALLBACK'] as const;
export type DecisionMaker = (typeof DECISION_MAKERS)[number];

export const IMPROVEMENT_STATUSES = ['NEW', 'APPLIED', 'DISMISSED'] as const;
export type ImprovementStatus = (typeof IMPROVEMENT_STATUSES)[number];

export const WORKFLOW_LIMITS = {
  nameMax: 80,
  descriptionMax: 600,
  maxNodes: 120,
  maxEdges: 240,
  maxInputs: 20,
  maxTags: 10,
  /** The largest result one step may keep (characters of JSON). */
  maxOutputChars: 900_000,
  /** The largest input the history keeps filled in. */
  maxInputChars: 200_000,
  /** How much of a result a list shows. */
  previewChars: 4_000,
  maxLoopItems: 200,
  maxParallel: 4,
  maxSubflowDepth: 3,
  maxRetries: 5,
  maxAgentSteps: 25,
  maxVersions: 100,
  /** A run longer than this is stopped, waiting time not counted. */
  maxRunMinutes: 120,
  /** A schedule may not fire more often than this. */
  minScheduleMinutes: 5,
  /** The most runs messages may start of one workflow in an hour. */
  maxEventRunsPerHour: 60,
  /** How much of a day's runs messages may use: the rest is kept for schedules and people. */
  eventShareOfDay: 0.5,
  /** How much of a message's text a run keeps. */
  maxEventText: 4_000,
  maxRecoveries: 3,
} as const;

/** The wait_kind of a run the kill switch paused; resuming everything carries it on. */
export const PAUSED_BY_SETTINGS = 'SETTINGS';

/** How long a working process may stay silent before its run is taken over. */
export const LEASE_MS = 120_000;
export const HEARTBEAT_MS = 15_000;

/** A step that did not work. Its code is what an error exit and the logs show. */
export class WorkflowStepError extends Error {
  constructor(
    readonly code: string,
    message: string,
    /** Worth another attempt: an outage, not a refusal. */
    readonly retryable = false
  ) {
    super(message);
    this.name = 'WorkflowStepError';
  }
}
