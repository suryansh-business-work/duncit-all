import type { StatusColorMap } from '@duncit/ui';

/** The copy keys and colours every value of the API goes by. Literal keys, so the translation check sees them all. */

type Keys = Readonly<Record<string, string>>;

/** The choices of a select or a filter, in the reader's words. */
export const optionsFrom = (keys: Keys, t: (key: string) => string) => Object.entries(keys).map(([value, key]) => ({ value, label: t(key) }));

export const WORKFLOW_STATUS_KEYS: Keys = { DRAFT: 'workflows.status.draft', ACTIVE: 'workflows.status.active', PAUSED: 'workflows.status.paused', ARCHIVED: 'workflows.status.archived' };
export const WORKFLOW_STATUS_COLORS: StatusColorMap = { DRAFT: 'default', ACTIVE: 'success', PAUSED: 'warning', ARCHIVED: 'default' };

export const RUN_STATUS_KEYS: Keys = {
  QUEUED: 'workflows.runStatus.queued',
  RUNNING: 'workflows.runStatus.running',
  PAUSED: 'workflows.runStatus.paused',
  WAITING: 'workflows.runStatus.waiting',
  SUCCEEDED: 'workflows.runStatus.succeeded',
  FAILED: 'workflows.runStatus.failed',
  STOPPED: 'workflows.runStatus.stopped',
  SKIPPED: 'workflows.runStatus.skipped',
};
export const RUN_STATUS_COLORS: StatusColorMap = { QUEUED: 'default', RUNNING: 'info', PAUSED: 'warning', WAITING: 'warning', SUCCEEDED: 'success', FAILED: 'error', STOPPED: 'default', SKIPPED: 'default' };

export const STEP_STATUS_KEYS: Keys = {
  RUNNING: 'workflows.stepStatus.running',
  WAITING: 'workflows.stepStatus.waiting',
  SUCCEEDED: 'workflows.stepStatus.succeeded',
  FAILED: 'workflows.stepStatus.failed',
  SKIPPED: 'workflows.stepStatus.skipped',
  INTERRUPTED: 'workflows.stepStatus.interrupted',
};
export const STEP_STATUS_COLORS: StatusColorMap = { RUNNING: 'info', WAITING: 'warning', SUCCEEDED: 'success', FAILED: 'error', SKIPPED: 'default', INTERRUPTED: 'error' };

export const TRIGGER_KEYS: Keys = { MANUAL: 'workflows.trigger.manual', SCHEDULE: 'workflows.trigger.schedule', MCP: 'workflows.trigger.mcp', SUBFLOW: 'workflows.trigger.subflow', RERUN: 'workflows.trigger.rerun', EVENT: 'workflows.trigger.event' };
export const SOURCE_KEYS: Keys = { PORTAL: 'workflows.source.portal', MCP: 'workflows.source.mcp', AI: 'workflows.source.ai', TEMPLATE: 'workflows.source.template', COPY: 'workflows.source.copy' };
export const MODE_KEYS: Keys = { LIVE: 'workflows.common.live', TEST: 'workflows.common.test' };
export const WAIT_KEYS: Keys = { APPROVAL: 'workflows.waitKind.approval', DELAY: 'workflows.waitKind.delay', SUBFLOW: 'workflows.waitKind.subflow', SETTINGS: 'workflows.waitKind.settings' };
export const APPROVAL_MODE_KEYS: Keys = { ALWAYS: 'workflows.approvalMode.always', RISKY: 'workflows.approvalMode.risky', TRUSTED: 'workflows.approvalMode.trusted' };
export const CONCURRENCY_KEYS: Keys = { SKIP: 'workflows.concurrency.skip', QUEUE: 'workflows.concurrency.queue', ALLOW: 'workflows.concurrency.allow' };
export const RISK_KEYS: Keys = { READ: 'workflows.risk.read', WRITE: 'workflows.risk.write', DESTRUCTIVE: 'workflows.risk.destructive' };
export const RISK_COLORS: StatusColorMap = { READ: 'success', WRITE: 'info', DESTRUCTIVE: 'error' };

export const APPROVAL_KIND_KEYS: Keys = { STEP: 'workflows.approvals.kindStep', CHANGE: 'workflows.approvals.kindChange', DECISION: 'workflows.approvals.kindDecision' };
export const APPROVAL_STATUS_KEYS: Keys = {
  PENDING: 'workflows.approvals.statusPending',
  APPROVED: 'workflows.approvals.statusApproved',
  REJECTED: 'workflows.approvals.statusRejected',
  EXPIRED: 'workflows.approvals.statusExpired',
  CANCELLED: 'workflows.approvals.statusCancelled',
};
export const APPROVAL_STATUS_COLORS: StatusColorMap = { PENDING: 'warning', APPROVED: 'success', REJECTED: 'error', EXPIRED: 'default', CANCELLED: 'default' };

export const VERDICT_KEYS: Keys = { PENDING: 'workflows.decisions.verdictPending', CORRECT: 'workflows.decisions.verdictCorrect', WRONG: 'workflows.decisions.verdictWrong' };
export const VERDICT_COLORS: StatusColorMap = { PENDING: 'default', CORRECT: 'success', WRONG: 'error' };
export const MAKER_KEYS: Keys = { AI: 'workflows.decisions.byAi', PERSON: 'workflows.decisions.byPerson', FALLBACK: 'workflows.decisions.byFallback' };
export const DECISION_KIND_KEYS: Keys = { DECISION: 'workflows.decisions.kindDecision', AGENT_ACTION: 'workflows.decisions.kindAction' };
export const IMPACT_KEYS: Keys = { HIGH: 'workflows.insights.impactHigh', MEDIUM: 'workflows.insights.impactMedium', LOW: 'workflows.insights.impactLow' };
export const IMPACT_COLORS: StatusColorMap = { HIGH: 'error', MEDIUM: 'warning', LOW: 'info' };

export const INPUT_TYPE_KEYS: Keys = {
  TEXT: 'workflows.inputs.typeText',
  LONG_TEXT: 'workflows.inputs.typeLongText',
  NUMBER: 'workflows.inputs.typeNumber',
  BOOLEAN: 'workflows.inputs.typeBoolean',
  DATE: 'workflows.inputs.typeDate',
  SELECT: 'workflows.inputs.typeSelect',
  JSON: 'workflows.inputs.typeJson',
};

export const GROUP_KEYS: Keys = {
  START: 'workflows.group.start',
  DUNCIT: 'workflows.group.duncit',
  SOCIAL: 'workflows.group.social',
  AI: 'workflows.group.ai',
  LOGIC: 'workflows.group.logic',
  DATA: 'workflows.group.data',
  PEOPLE: 'workflows.group.people',
  CHECKS: 'workflows.group.checks',
};

export const EXIT_KEYS: Keys = {
  next: 'workflows.exit.next',
  yes: 'workflows.exit.yes',
  no: 'workflows.exit.no',
  each: 'workflows.exit.each',
  done: 'workflows.exit.done',
  approved: 'workflows.exit.approved',
  rejected: 'workflows.exit.rejected',
  pass: 'workflows.exit.pass',
  fail: 'workflows.exit.fail',
  other: 'workflows.exit.other',
  error: 'workflows.exit.error',
  empty: 'workflows.exit.empty',
};

export const FIELD_KEYS: Keys = {
  tool: 'workflows.field.tool',
  args: 'workflows.field.args',
  undo_tool: 'workflows.field.undo_tool',
  undo_args: 'workflows.field.undo_args',
  query: 'workflows.field.query',
  sources: 'workflows.field.sources',
  top_k: 'workflows.field.top_k',
  workflow_id: 'workflows.field.workflow_id',
  inputs: 'workflows.field.inputs',
  prompt: 'workflows.field.prompt',
  instructions: 'workflows.field.instructions',
  format: 'workflows.field.format',
  shape: 'workflows.field.shape',
  model: 'workflows.field.model',
  question: 'workflows.field.question',
  context: 'workflows.field.context',
  options: 'workflows.field.options',
  min_confidence: 'workflows.field.min_confidence',
  when_unsure: 'workflows.field.when_unsure',
  goal: 'workflows.field.goal',
  allow_changes: 'workflows.field.allow_changes',
  categories: 'workflows.field.categories',
  tools: 'workflows.field.tools',
  max_steps: 'workflows.field.max_steps',
  mode: 'workflows.field.mode',
  rules: 'workflows.field.rules',
  value: 'workflows.field.value',
  items: 'workflows.field.items',
  max_items: 'workflows.field.max_items',
  stop_on_error: 'workflows.field.stop_on_error',
  collect: 'workflows.field.collect',
  wait: 'workflows.field.wait',
  amount: 'workflows.field.amount',
  unit: 'workflows.field.unit',
  until: 'workflows.field.until',
  name: 'workflows.field.name',
  operation: 'workflows.field.operation',
  source: 'workflows.field.source',
  path: 'workflows.field.path',
  direction: 'workflows.field.direction',
  limit: 'workflows.field.limit',
  text: 'workflows.field.text',
  method: 'workflows.field.method',
  url: 'workflows.field.url',
  body: 'workflows.field.body',
  title: 'workflows.field.title',
  message: 'workflows.field.message',
  expires_hours: 'workflows.field.expires_hours',
  channel: 'workflows.field.channel',
  to: 'workflows.field.to',
  on_fail: 'workflows.field.on_fail',
  status: 'workflows.field.status',
  output: 'workflows.field.output',
  on_error: 'workflows.field.on_error',
  retries: 'workflows.field.retries',
  retry_wait_seconds: 'workflows.field.retry_wait_seconds',
  timeout_seconds: 'workflows.field.timeout_seconds',
  on_empty: 'workflows.field.on_empty',
  starts_on: 'workflows.field.starts_on',
  accounts: 'workflows.field.accounts',
  chats: 'workflows.field.chats',
  keywords: 'workflows.field.keywords',
  max_per_hour: 'workflows.field.max_per_hour',
  account_id: 'workflows.field.account_id',
  content: 'workflows.field.content',
  choices: 'workflows.field.choices',
  many_answers: 'workflows.field.many_answers',
  reply_to: 'workflows.field.reply_to',
  account_ids: 'workflows.field.account_ids',
  post_type: 'workflows.field.post_type',
  media_type: 'workflows.field.media_type',
  publish: 'workflows.field.publish',
  scheduled_at: 'workflows.field.scheduled_at',
  first_comment: 'workflows.field.first_comment',
  reply_on: 'workflows.field.reply_on',
  target_id: 'workflows.field.target_id',
  media_id: 'workflows.field.media_id',
  link_url: 'workflows.field.link_url',
  budget: 'workflows.field.budget',
  budget_limit: 'workflows.field.budget_limit',
  days: 'workflows.field.days',
  cities: 'workflows.field.cities',
  age_min: 'workflows.field.age_min',
  age_max: 'workflows.field.age_max',
  action: 'workflows.field.action',
  boost_id: 'workflows.field.boost_id',
};
