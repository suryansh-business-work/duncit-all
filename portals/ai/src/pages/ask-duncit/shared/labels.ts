/**
 * The copy key of every Ask Duncit server code these pages show, each written
 * out once as a literal so the translation gate can see it.
 */

export const OUTCOMES = ['ANSWERED', 'LOW_CONFIDENCE', 'UNRESOLVED', 'OUT_OF_CONTEXT', 'BLOCKED', 'FAILED', 'STOPPED', 'RUNNING'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const OUTCOME_KEY: Readonly<Record<Outcome, string>> = {
  ANSWERED: 'ai.askDuncit.logs.outcome.ANSWERED',
  LOW_CONFIDENCE: 'ai.askDuncit.logs.outcome.LOW_CONFIDENCE',
  UNRESOLVED: 'ai.askDuncit.logs.outcome.UNRESOLVED',
  OUT_OF_CONTEXT: 'ai.askDuncit.logs.outcome.OUT_OF_CONTEXT',
  BLOCKED: 'ai.askDuncit.logs.outcome.BLOCKED',
  FAILED: 'ai.askDuncit.logs.outcome.FAILED',
  STOPPED: 'ai.askDuncit.logs.outcome.STOPPED',
  RUNNING: 'ai.askDuncit.logs.outcome.RUNNING',
};

type ChipColor = 'default' | 'success' | 'warning' | 'error' | 'info';

export const OUTCOME_COLOR: Readonly<Record<Outcome, ChipColor>> = {
  ANSWERED: 'success',
  LOW_CONFIDENCE: 'warning',
  UNRESOLVED: 'warning',
  OUT_OF_CONTEXT: 'default',
  BLOCKED: 'error',
  FAILED: 'error',
  STOPPED: 'default',
  RUNNING: 'info',
};

export const USER_STATES = ['ROLE', 'CUSTOM', 'READ_ONLY', 'BLOCKED', 'SUSPENDED'] as const;
export type UserState = (typeof USER_STATES)[number];

export const USER_STATE_KEY: Readonly<Record<UserState, string>> = {
  ROLE: 'ai.askDuncit.users.states.ROLE',
  CUSTOM: 'ai.askDuncit.users.states.CUSTOM',
  READ_ONLY: 'ai.askDuncit.users.states.READ_ONLY',
  BLOCKED: 'ai.askDuncit.users.states.BLOCKED',
  SUSPENDED: 'ai.askDuncit.users.states.SUSPENDED',
};

export const USER_STATE_COLOR: Readonly<Record<UserState, ChipColor>> = {
  ROLE: 'default',
  CUSTOM: 'info',
  READ_ONLY: 'warning',
  BLOCKED: 'error',
  SUSPENDED: 'error',
};

export const STANDINGS = ['ALLOWED', 'BLOCKED', 'WRITES_OFF', 'PERSON_ONLY', 'NOT_IN_APP', 'AREA_OFF', 'NO_PORTAL_ACCESS', 'DISABLED'] as const;

const STANDING_KEYS: Readonly<Record<string, string>> = {
  ALLOWED: 'ai.askDuncit.standing.ALLOWED',
  BLOCKED: 'ai.askDuncit.standing.BLOCKED',
  WRITES_OFF: 'ai.askDuncit.standing.WRITES_OFF',
  PERSON_ONLY: 'ai.askDuncit.standing.PERSON_ONLY',
  NOT_IN_APP: 'ai.askDuncit.standing.NOT_IN_APP',
  AREA_OFF: 'ai.askDuncit.standing.AREA_OFF',
  NO_PORTAL_ACCESS: 'ai.askDuncit.standing.NO_PORTAL_ACCESS',
  DISABLED: 'ai.askDuncit.standing.DISABLED',
};
export const standingKey = (standing: string): string => STANDING_KEYS[standing] ?? 'ai.askDuncit.unknown';

const SOURCE_KEYS: Readonly<Record<string, string>> = {
  system_prompt: 'ai.askDuncit.source.system_prompt',
  role_instructions: 'ai.askDuncit.source.role_instructions',
  custom_blocks: 'ai.askDuncit.source.custom_blocks',
  account_snapshot: 'ai.askDuncit.source.account_snapshot',
  selected_city: 'ai.askDuncit.source.selected_city',
  upcoming_bookings: 'ai.askDuncit.source.upcoming_bookings',
  current_page: 'ai.askDuncit.source.current_page',
  app_guide: 'ai.askDuncit.source.app_guide',
  knowledge: 'ai.askDuncit.source.knowledge',
  likely_tools: 'ai.askDuncit.source.likely_tools',
  guardrails: 'ai.askDuncit.source.guardrails',
};
export const sourceKey = (source: string): string => SOURCE_KEYS[source] ?? 'ai.askDuncit.unknown';

const FROM_KEYS: Readonly<Record<string, string>> = {
  AI_LIBRARY: 'ai.askDuncit.context.from.AI_LIBRARY',
  CONTROL_CENTER: 'ai.askDuncit.context.from.CONTROL_CENTER',
  CONTEXT: 'ai.askDuncit.context.from.CONTEXT',
  KNOWLEDGE: 'ai.askDuncit.context.from.KNOWLEDGE',
  BUILT_IN: 'ai.askDuncit.context.from.BUILT_IN',
  LIVE: 'ai.askDuncit.context.from.LIVE',
};
export const fromKey = (from: string): string => FROM_KEYS[from] ?? 'ai.askDuncit.unknown';
