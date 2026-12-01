import type { AuthUser } from '@context';
import type { SpeechMediaRef } from '../speech.types';
import type { SpeechLane, SpeechProviderKey } from '../speech.constants';

/**
 * Every place in Duncit that turns speech into text, in one list.
 *
 * A module owns its integration: it says what the recording is, who may read
 * the transcript, and what to do with it when it is ready. This file only keeps
 * the list, so the service never imports the modules it serves.
 */

/** A job as an integration's hooks see it. */
export interface SpeechJobView {
  id: string;
  integration: string;
  source_id: string;
  requested_by: string;
  media: SpeechMediaRef;
  file_name: string;
}

export interface CompletedTranscript {
  transcript_id: string;
  text: string;
  language: string;
  duration_ms: number;
  provider: SpeechProviderKey;
  model: string;
}

export interface SpeechIntegration {
  key: string;
  /** The console it belongs to, as its address starts (crm, employee, marketing…). */
  portal: string;
  label: string;
  description: string;
  /** Whether it works before an administrator has said anything. */
  default_enabled: boolean;
  lane: SpeechLane;
  /** What it used before Speech Intelligence, and still uses while the local engine is off. Null: nothing. */
  legacy_provider: SpeechProviderKey | null;
  /** The words are kept only where the feature itself keeps them, never here. */
  ephemeral: boolean;
  /** Roles that may read its transcripts without being the person who asked. Shown in Settings › Permissions. */
  read_roles: readonly string[];
  /** A closer rule than a role: a call's two people, a file's own visibility. */
  canRead?: (user: AuthUser, job: SpeechJobView) => Promise<boolean>;
  /** Read by nobody but the people `canRead` names: being a Super Admin is not enough. */
  participants_only?: boolean;
  /** What the owner does with a finished transcript. Run again until it succeeds. */
  onCompleted?: (job: SpeechJobView, transcript: CompletedTranscript) => Promise<void>;
  /** What the owner does when a person corrected the words afterwards. */
  onCorrected?: (job: SpeechJobView, text: string) => Promise<void>;
  /** What the owner does when it will not be transcribed. */
  onFailed?: (job: SpeechJobView, message: string) => Promise<void>;
}

const registry = new Map<string, SpeechIntegration>();

/** Add an integration. Called once, by the module that owns it. */
export function registerSpeechIntegration(integration: SpeechIntegration): void {
  registry.set(integration.key, integration);
}

export const speechIntegration = (key: string): SpeechIntegration | undefined => registry.get(key);

export const speechIntegrations = (): SpeechIntegration[] => [...registry.values()].sort((a, b) => a.key.localeCompare(b.key));
