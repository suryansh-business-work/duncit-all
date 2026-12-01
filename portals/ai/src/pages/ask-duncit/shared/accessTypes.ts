import type { AuditRow, FeatureKey, RoleKey } from './types';
import type { Outcome, UserState } from './labels';

/** Ask Duncit Logs, User Access, Prompt Injection and Prompt Context — the shapes their queries select. */

export interface TurnRow {
  id: string;
  conversation_id: string;
  user_id: string;
  user_name: string;
  role_key: string;
  surface: string;
  question: string;
  answer: string;
  outcome: Outcome;
  tools: string[];
  confidence: number | null;
  feedback_rating: string | null;
  model: string;
  tokens: number;
  cost_usd: number;
  latency_ms: number;
  first_token_ms: number;
  created_at: string;
}

export interface TurnDetail {
  turn: TurnRow & { locale: string; page_route: string; error_code: string };
  answer: string;
  eval_reason: string;
  feedback_comment: string;
  prompt_tokens: number;
  completion_tokens: number;
  knowledge: string[];
  attachments: number;
  tool_calls: Array<{ name: string; title: string; risk: string; status: string; duration_ms: number; error_code: string }>;
  trace_context: Array<{ key: string; chars: number }>;
  trace_searches: Array<{ query: string; found: string[] }>;
  tools_available: number;
  rounds: number;
  actions: Array<{ id: string; tool_title: string; risk: string; status: string; args_preview: string; error_message: string }>;
  events: Array<Pick<AuditRow, 'id' | 'type' | 'status' | 'violation_kind' | 'tool' | 'error_message' | 'created_at'>>;
}

export const ACCESS_LEVELS = ['ROLE', 'READ_ONLY', 'BLOCKED'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export interface UserRow {
  id: string;
  user_id: string;
  user_name: string;
  role_key: string;
  state: UserState;
  access: AccessLevel;
  allowed_categories: string[] | null;
  approve_all_writes: boolean | null;
  messages_per_minute: number | null;
  messages_per_day: number | null;
  tokens_per_day: number | null;
  model: string;
  disabled_features: FeatureKey[];
  instructions: string;
  note: string;
  expires_at: string | null;
  customized: boolean;
  suspended_until: string | null;
  messages: number;
  violations: number;
  last_used_at: string | null;
}

export interface UserDetail {
  user: UserRow;
  username: string;
  account_roles: string[];
  held_roles: RoleKey[];
  active_role: RoleKey;
  messages_today: number;
  messages_per_day: number;
  tools_allowed: number;
  tools_needing_approval: number;
  tools_total: number;
}

export type ToolOverride = 'ALLOW' | 'BLOCK' | 'DEFAULT';

export interface UserToolRow {
  name: string;
  title: string;
  summary: string;
  category_label: string;
  risk: string;
  built_in: boolean;
  standing: string;
  approval_required: boolean;
  override: ToolOverride;
}

export interface Person {
  id: string;
  name: string;
  username: string;
}

export interface Guard {
  strictness: 'STANDARD' | 'STRICT';
  block_escalation: boolean;
  flagged_content: 'FENCE' | 'WITHHOLD';
  block_external_links: boolean;
  blocked_phrases: string[];
  auto_suspend: boolean;
  suspend_after: number;
  suspend_window_minutes: number;
  suspend_hours: number;
}

export interface GuardRule {
  id: string;
  label: string;
  blocking: boolean;
  locked: boolean;
}

export interface GuardVerdict {
  blocked: boolean;
  escalation: boolean;
  rules: string[];
}

export const CONTEXT_SOURCE_KEYS = ['custom_blocks', 'account_snapshot', 'selected_city', 'upcoming_bookings', 'current_page', 'app_guide', 'faqs', 'likely_tools'] as const;
export type ContextSourceKey = (typeof CONTEXT_SOURCE_KEYS)[number];

export type ContextSources = Record<ContextSourceKey, boolean> & {
  likely_tool_count: number;
  knowledge_passages: number;
  max_context_chars: number;
};

export const CONTEXT_PAGES = ['POD', 'CLUB', 'VENUE', 'PROFILE', 'WALLET'] as const;
export const CONTEXT_APPS = ['MWEB', 'NATIVE'] as const;

export interface ContextBlock {
  id: string;
  title: string;
  body: string;
  enabled: boolean;
  priority: number;
  audience_roles: RoleKey[];
  user_ids: string[];
  surfaces: string[];
  entity_types: string[];
  starts_at: string | null;
  ends_at: string | null;
  used: number;
  updated_at: string | null;
}

export interface PromptSection {
  key: string;
  source: string;
  enabled: boolean;
  chars: number;
  content: string;
}
