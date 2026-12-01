import type { AskDuncitRoleKey } from '../askDuncit.constants';

/**
 * A suggestion bubble. Built-in bubbles carry a localization key (the app
 * renders the person's language and sends that text); an operator's own bubble
 * carries its text directly. `context` limits it to one kind of page.
 */
export interface AskDuncitSuggestion {
  id: string;
  label_key: string | null;
  label: string | null;
  /** POD | CLUB | VENUE | PROFILE | WALLET … ; null = everywhere. */
  context: string | null;
}

/** Everything one assistant role may do — edited in the AI Agent Control Center. */
export interface AskDuncitRolePolicy {
  role_key: AskDuncitRoleKey;
  enabled: boolean;
  /** Stops this role's conversations at once, with the reason shown in the app. */
  kill_switch: boolean;
  /** '' uses the default model. */
  model: string;
  max_output_tokens: number;
  /** False = read-only assistant for this role. */
  allow_write: boolean;
  /** MCP categories this role's assistant may use; `*` = whatever the account's consoles reach. */
  allowed_categories: string[];
  /** Extra tools by name, outside the categories. */
  allowed_tools: string[];
  blocked_tools: string[];
  /** WRITE tools that must be approved even when approve_all_writes is off. */
  approval_tools: string[];
  /**
   * Only what the member apps themselves send (mcp/appOperations.generated.ts),
   * never a console's operation that happens to share an area. Off for staff.
   */
  app_tools_only: boolean;
  /** Every write waits for the person's explicit yes (destructive ones always do). */
  approve_all_writes: boolean;
  messages_per_minute: number;
  messages_per_day: number;
  tokens_per_day: number;
  /** Role-specific instructions appended to the system prompt. */
  instructions: string;
  suggestions: AskDuncitSuggestion[];
}

export interface AskDuncitFeatures {
  voice: boolean;
  uploads: boolean;
  memory: boolean;
  proactive_alerts: boolean;
  knowledge_base: boolean;
  write_actions: boolean;
  evaluation: boolean;
  rollback: boolean;
  handover: boolean;
  chat_history: boolean;
}

/** How a message or a piece of content that looks like an injection is treated. */
export const GUARD_STRICTNESS = ['STANDARD', 'STRICT'] as const;
export type GuardStrictness = (typeof GUARD_STRICTNESS)[number];
export const FLAGGED_CONTENT_MODES = ['FENCE', 'WITHHOLD'] as const;
export type FlaggedContentMode = (typeof FLAGGED_CONTENT_MODES)[number];

/**
 * The prompt-injection settings. They only ever ADD protection: the blocking
 * rules (guard/askDuncit.guard.ts) stay on whatever is saved here.
 */
export interface AskDuncitGuard {
  /** STRICT also blocks the rules that otherwise only flag. */
  strictness: GuardStrictness;
  /** Refuse a message that claims a role or asks for other people's data. */
  block_escalation: boolean;
  /** Files, tool results and articles that look like instructions: fenced, or kept from the model. */
  flagged_content: FlaggedContentMode;
  /** Remove links that do not lead to Duncit from answers. */
  block_external_links: boolean;
  /** Extra phrases that refuse a message — plain text, any case. */
  blocked_phrases: string[];
  /** Pause a person after repeated injection attempts. */
  auto_suspend: boolean;
  suspend_after: number;
  suspend_window_minutes: number;
  suspend_hours: number;
}

/** Where the assistant's context comes from, and how much of it. */
export interface AskDuncitContextSources {
  account_snapshot: boolean;
  upcoming_bookings: boolean;
  selected_city: boolean;
  current_page: boolean;
  app_guide: boolean;
  faqs: boolean;
  custom_blocks: boolean;
  likely_tools: boolean;
  likely_tool_count: number;
  knowledge_passages: number;
  max_context_chars: number;
}

export interface AskDuncitSettingsValue {
  enabled: boolean;
  /** The emergency stop for every role. */
  kill_switch: boolean;
  kill_switch_reason: string;
  default_model: string;
  evaluator_model: string;
  transcription_model: string;
  speech_model: string;
  speech_voice: string;
  temperature: number;
  max_output_tokens: number;
  max_tool_rounds: number;
  history_turns: number;
  max_input_chars: number;
  max_attachments: number;
  max_attachment_mb: number;
  /** A message whose evaluated confidence is below this is marked low-confidence. */
  low_confidence_threshold: number;
  features: AskDuncitFeatures;
  guard: AskDuncitGuard;
  context: AskDuncitContextSources;
  roles: AskDuncitRolePolicy[];
  updated_at: string | null;
  updated_by: string | null;
}

export type AskDuncitSettingsInput = Partial<
  Omit<AskDuncitSettingsValue, 'roles' | 'features' | 'guard' | 'context' | 'updated_at' | 'updated_by'>
> & { features?: Partial<AskDuncitFeatures>; guard?: Partial<AskDuncitGuard>; context?: Partial<AskDuncitContextSources> };

export type AskDuncitRolePolicyInput = Partial<Omit<AskDuncitRolePolicy, 'role_key'>>;
