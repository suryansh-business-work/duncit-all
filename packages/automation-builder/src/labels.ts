/**
 * The copy key for every stable id the server stores — exit names, trigger
 * kinds, statuses, operators, units. Only the wording is translated; the ids
 * stay what the server wrote.
 *
 * Every key below is a literal, never composed — the localization gate greps
 * for them (see localization-literal-keys).
 */

export const HANDLE_LABEL_KEYS: Record<string, string> = {
  next: 'ai.automation.handles.next',
  yes: 'ai.automation.handles.yes',
  no: 'ai.automation.handles.no',
  reply: 'ai.automation.handles.reply',
  timeout: 'ai.automation.handles.timeout',
  other: 'ai.automation.handles.other',
  // The onboarding step's exits.
  ok: 'ai.automation.handles.ok',
  invalid: 'ai.automation.handles.invalid',
  none: 'ai.automation.handles.none',
  ask: 'ai.automation.handles.ask',
  done: 'ai.automation.handles.done',
  failed: 'ai.automation.handles.failed',
  found: 'ai.automation.handles.found',
};

export const TRIGGER_LABEL_KEYS: Record<string, string> = {
  INBOUND_MESSAGE: 'ai.automation.trigger.INBOUND_MESSAGE',
  INBOUND_EMAIL: 'ai.automation.trigger.INBOUND_EMAIL',
  MANUAL: 'ai.automation.trigger.MANUAL',
};

export const FLOW_STATUS_KEYS: Record<string, string> = {
  DRAFT: 'ai.automation.status.DRAFT',
  ACTIVE: 'ai.automation.status.ACTIVE',
  PAUSED: 'ai.automation.status.PAUSED',
};

export const RUN_STATUS_KEYS: Record<string, string> = {
  RUNNING: 'ai.automation.runs.statuses.RUNNING',
  WAITING_REPLY: 'ai.automation.runs.statuses.WAITING_REPLY',
  WAITING_DELAY: 'ai.automation.runs.statuses.WAITING_DELAY',
  COMPLETED: 'ai.automation.runs.statuses.COMPLETED',
  FAILED: 'ai.automation.runs.statuses.FAILED',
  CANCELLED: 'ai.automation.runs.statuses.CANCELLED',
};

export const RUN_MODE_KEYS: Record<string, string> = {
  LIVE: 'ai.automation.runs.modes.LIVE',
  TEST: 'ai.automation.runs.modes.TEST',
};

export const STEP_STATUS_KEYS: Record<string, string> = {
  OK: 'ai.automation.runs.stepStatuses.OK',
  SKIPPED: 'ai.automation.runs.stepStatuses.SKIPPED',
  FAILED: 'ai.automation.runs.stepStatuses.FAILED',
  WAITING: 'ai.automation.runs.stepStatuses.WAITING',
};

export const CONDITION_OP_KEYS: Record<string, string> = {
  contains: 'ai.automation.inspector.condition.ops.contains',
  equals: 'ai.automation.inspector.condition.ops.equals',
  starts_with: 'ai.automation.inspector.condition.ops.starts_with',
  matches: 'ai.automation.inspector.condition.ops.matches',
  is_empty: 'ai.automation.inspector.condition.ops.is_empty',
  not_empty: 'ai.automation.inspector.condition.ops.not_empty',
};

export const DELAY_UNIT_KEYS: Record<string, string> = {
  MINUTES: 'ai.automation.inspector.delay.units.MINUTES',
  HOURS: 'ai.automation.inspector.delay.units.HOURS',
  DAYS: 'ai.automation.inspector.delay.units.DAYS',
};

export const MEDIA_KIND_KEYS: Record<string, string> = {
  IMAGE: 'ai.automation.inspector.media.kinds.IMAGE',
  VIDEO: 'ai.automation.inspector.media.kinds.VIDEO',
  AUDIO: 'ai.automation.inspector.media.kinds.AUDIO',
  DOCUMENT: 'ai.automation.inspector.media.kinds.DOCUMENT',
};
