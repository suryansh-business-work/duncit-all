import { SPEECH_PROVIDERS, type SpeechProviderKey } from '../speech.constants';

export interface QualityCriterion {
  key: string;
  label: string;
  /** What the reviewer looks for, in words the model is given. */
  guidance: string;
  weight: number;
  /** Needs to know who was speaking: scored only when the transcript says. */
  needs_speakers: boolean;
}

export interface IntegrationSettings {
  enabled?: boolean;
  /** AUTO follows the provider order. */
  provider?: SpeechProviderKey | 'AUTO';
  /** May its recordings leave Duncit when the local engine fails? */
  allow_external?: boolean;
  /** Read the finished transcript with AI: summary, action items and the quality score. */
  analyze?: boolean;
}

export interface SpeechSettings {
  provider_priority: SpeechProviderKey[];
  /** Names and words the engine should expect, e.g. product names. */
  vocabulary: string;
  /** The languages an automatic guess may land on. Empty: any. */
  candidate_languages: string[];
  /** Days a transcript is kept; 0 keeps it. */
  transcript_retention_days: number;
  /** Days a job's row is kept; 0 keeps it. */
  job_retention_days: number;
  /** Phone numbers, emails, card and ID numbers are masked before a transcript is stored. */
  redact_sensitive: boolean;
  engine: {
    beam_size: number;
    chunk_minutes: number;
    denoise: boolean;
    cpu_pause_percent: number;
    memory_pause_percent: number;
    idle_unload_minutes: number;
  };
  criteria: QualityCriterion[];
  integrations: Record<string, IntegrationSettings>;
}

const criterion = (key: string, label: string, weight: number, needs_speakers: boolean, guidance: string): QualityCriterion => ({ key, label, guidance, weight, needs_speakers });

/** The proposed coaching criteria. Their weights always add up to 100. */
export const DEFAULT_CRITERIA: readonly QualityCriterion[] = [
  criterion('clarity', 'Communication clarity', 15, false, 'Ideas are put simply and in order; the listener does not have to ask what was meant.'),
  criterion('listening', 'Active listening', 15, true, 'Replies answer what was actually said, refer back to it, and the other person is allowed to finish.'),
  criterion('product', 'Product knowledge', 15, false, 'Statements about the product, prices and process are specific and consistent through the call.'),
  criterion('problem_solving', 'Problem-solving', 10, false, 'The problem is identified and a workable next step or solution is offered.'),
  criterion('language', 'Professional language', 10, false, 'Polite, respectful wording without slang that could offend.'),
  criterion('delivery', 'Evidence-based delivery effectiveness', 10, false, 'Claims are backed with facts, numbers or examples said in the conversation.'),
  criterion('time', 'Time management', 5, false, 'The conversation stays on its purpose and does not drag or rush.'),
  criterion('questions', 'Questioning skills', 5, true, 'Open questions are asked to understand needs before proposing.'),
  criterion('decisions', 'Actionable decisions', 10, false, 'The conversation ends with clear decisions, owners or dates.'),
  criterion('closing', 'Call closing', 5, false, 'The close summarises what was agreed and what happens next.'),
];

/** The languages Duncit works in. Urdu is left out on purpose: spoken Hindi is easily heard as Urdu and then written in Arabic script. */
export const DEFAULT_LANGUAGES: readonly string[] = ['hi', 'en', 'mr', 'gu', 'bn', 'pa', 'ta', 'te', 'kn', 'ml'];

export const SPEECH_SETTINGS_DEFAULTS: SpeechSettings = {
  provider_priority: [...SPEECH_PROVIDERS],
  vocabulary: 'Duncit, pod, host, venue, club admin, WhatsApp, UPI.',
  candidate_languages: [...DEFAULT_LANGUAGES],
  transcript_retention_days: 365,
  job_retention_days: 365,
  redact_sensitive: false,
  engine: { beam_size: 5, chunk_minutes: 5, denoise: false, cpu_pause_percent: 85, memory_pause_percent: 90, idle_unload_minutes: 30 },
  criteria: [...DEFAULT_CRITERIA],
  integrations: {},
};
