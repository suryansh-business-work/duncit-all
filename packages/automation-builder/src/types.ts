import type { WhatsappBotNumber, WhatsappBotProvider } from '@duncit/gql-types';

export type { WhatsappBotProvider } from '@duncit/gql-types';

/**
 * The automation API as the builder reads it. Node `data` travels as JSON, so
 * the graph stays one shape however many step kinds there are.
 */

export type AutomationChannel = 'WHATSAPP' | 'EMAIL';
export type FlowStatus = 'DRAFT' | 'ACTIVE' | 'PAUSED';
export type RunMode = 'LIVE' | 'TEST';
export type RunStatus = 'RUNNING' | 'WAITING_REPLY' | 'WAITING_DELAY' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type StepStatus = 'OK' | 'SKIPPED' | 'FAILED' | 'WAITING';

/** A step's settings: whatever its kind stores. */
export type NodeData = Record<string, unknown>;

export interface FlowNodeDto {
  id: string;
  kind: string;
  x: number;
  y: number;
  /** JSON. */
  data: string;
}

export interface FlowEdgeDto {
  id: string;
  source: string;
  source_handle: string;
  target: string;
}

export interface FlowIssue {
  node_id: string | null;
  message: string;
}

export interface AutomationFlow {
  id: string;
  name: string;
  description: string;
  channel: AutomationChannel;
  /** WhatsApp only: the provider the bot answers through; null on an email flow. */
  provider: WhatsappBotProvider | null;
  /** WhatsApp only: the numbers the bot answers on. */
  numbers: string[];
  test_mode: boolean;
  test_numbers: string[];
  /** OpenWA: hours a person's own message keeps the bot quiet in that chat. */
  takeover_hours: number;
  status: FlowStatus;
  nodes: FlowNodeDto[];
  edges: FlowEdgeDto[];
  trigger: string;
  issues: FlowIssue[];
  run_count: number;
  last_run_at: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface RunContact {
  name: string;
  phone: string;
  email: string;
}

export interface RunStep {
  node_id: string;
  kind: string;
  status: StepStatus;
  detail: string;
  at: string;
}

export interface RunMessage {
  id: string;
  direction: 'IN' | 'OUT' | 'SYSTEM';
  kind: string;
  text: string;
  subject: string;
  html: string;
  template_name: string;
  buttons: string[];
  delivered: boolean;
  at: string;
}

export interface AutomationRun {
  id: string;
  flow_id: string;
  flow_name: string;
  channel: AutomationChannel;
  mode: RunMode;
  deliver: boolean;
  status: RunStatus;
  contact: RunContact;
  trigger_text: string;
  trigger_subject: string;
  variables_json: string;
  current_node_id: string;
  steps: RunStep[];
  messages: RunMessage[];
  error: string;
  started_at: string | null;
  finished_at: string | null;
  resume_at: string | null;
  wait_until: string | null;
}

export interface AisensyCampaignOption {
  name: string;
  status: string;
  template_name: string;
  type: string;
  media_url: string;
  media_filename: string;
}

export interface AisensyTemplateButton {
  type: string;
  text: string;
  url: string;
  url_param: number;
}

export interface AisensyTemplateOption {
  id: string;
  name: string;
  status: string;
  category: string;
  language: string;
  body: string;
  param_count: number;
  header: string;
  header_format: string;
  needs_media: boolean;
  footer: string;
  buttons: string[];
  cta_buttons: AisensyTemplateButton[];
}

export interface EmailSenderOption {
  id: string;
  name: string;
  from_address: string;
  is_default: boolean;
}

export interface EmailTemplateOption {
  slug: string;
  name: string;
  subject: string;
  variables: string[];
}

export interface MailboxOption {
  email: string;
  display_name: string;
  is_active: boolean;
}

export interface PromptOption {
  id: string;
  name: string;
  category: string;
  kind: string;
}

/** One onboarding engine action an OpenWA bot step may run: its exits and the {{onboarding.*}} values it reads and writes. */
export interface OnboardingActionOption {
  action: string;
  exits: string[];
  reads: string[];
  writes: string[];
}

export interface AutomationOptions {
  channel: AutomationChannel;
  /** The step kinds this channel (and provider) may use — the palette offers exactly these. */
  node_kinds: string[];
  variables: { name: string; description: string }[];
  prompts: PromptOption[];
  whatsapp_configured: boolean;
  project_configured: boolean;
  campaigns: AisensyCampaignOption[];
  templates: AisensyTemplateOption[];
  saved_campaign_names: { id: string; name: string; description: string }[];
  webhook_url: string;
  webhook_secret_set: boolean;
  email_senders: EmailSenderOption[];
  email_templates: EmailTemplateOption[];
  email_categories: string[];
  mailboxes: MailboxOption[];
  /** OpenWA bots only (empty elsewhere). Optional so a server that predates the onboarding step still loads the builder. */
  onboarding_actions?: OnboardingActionOption[];
}

/** One row of the flows list — the list never needs the graph itself. */
export type AutomationFlowRow = Pick<
  AutomationFlow,
  'id' | 'name' | 'description' | 'status' | 'trigger' | 'run_count' | 'last_run_at' | 'updated_at'
>;

/** A number a bot can run on, as the bot settings and the run pickers show it. */
export type BotNumber = Pick<WhatsappBotNumber, 'key' | 'label' | 'phone' | 'status' | 'ready'>;
