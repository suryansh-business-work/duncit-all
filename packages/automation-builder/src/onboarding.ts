import type { NodeData, OnboardingActionOption } from './types';

/**
 * The onboarding step's copy. The actions themselves — the list the inspector
 * offers, each one's exits and its variables — come from the server
 * (`automationOptions.onboarding_actions`, built from bot.onboarding.actions.ts),
 * and the inspector saves the picked action's exits on the step, so the canvas
 * draws its handles without the options query and without a second copy here.
 *
 * Every key below is a literal, never composed — the localization gate greps
 * for them (see localization-literal-keys).
 */

export const ONBOARDING_ACTION_LABEL_KEYS: Readonly<Record<string, string>> = {
  list_kinds: 'ai.automation.inspector.onboarding.actions.list_kinds',
  pick_kind: 'ai.automation.inspector.onboarding.actions.pick_kind',
  list_categories: 'ai.automation.inspector.onboarding.actions.list_categories',
  pick_category: 'ai.automation.inspector.onboarding.actions.pick_category',
  survey_step: 'ai.automation.inspector.onboarding.actions.survey_step',
  send_email_code: 'ai.automation.inspector.onboarding.actions.send_email_code',
  verify_email_code: 'ai.automation.inspector.onboarding.actions.verify_email_code',
  list_dates: 'ai.automation.inspector.onboarding.actions.list_dates',
  pick_date: 'ai.automation.inspector.onboarding.actions.pick_date',
  pick_slot: 'ai.automation.inspector.onboarding.actions.pick_slot',
  book: 'ai.automation.inspector.onboarding.actions.book',
  status: 'ai.automation.inspector.onboarding.actions.status',
  reschedule: 'ai.automation.inspector.onboarding.actions.reschedule',
  cancel: 'ai.automation.inspector.onboarding.actions.cancel',
};

export const ONBOARDING_ACTION_HINT_KEYS: Readonly<Record<string, string>> = {
  list_kinds: 'ai.automation.inspector.onboarding.actionHints.list_kinds',
  pick_kind: 'ai.automation.inspector.onboarding.actionHints.pick_kind',
  list_categories: 'ai.automation.inspector.onboarding.actionHints.list_categories',
  pick_category: 'ai.automation.inspector.onboarding.actionHints.pick_category',
  survey_step: 'ai.automation.inspector.onboarding.actionHints.survey_step',
  send_email_code: 'ai.automation.inspector.onboarding.actionHints.send_email_code',
  verify_email_code: 'ai.automation.inspector.onboarding.actionHints.verify_email_code',
  list_dates: 'ai.automation.inspector.onboarding.actionHints.list_dates',
  pick_date: 'ai.automation.inspector.onboarding.actionHints.pick_date',
  pick_slot: 'ai.automation.inspector.onboarding.actionHints.pick_slot',
  book: 'ai.automation.inspector.onboarding.actionHints.book',
  status: 'ai.automation.inspector.onboarding.actionHints.status',
  reschedule: 'ai.automation.inspector.onboarding.actionHints.reschedule',
  cancel: 'ai.automation.inspector.onboarding.actionHints.cancel',
};

/** A step's picked action as text; blank when none is picked. */
export const onboardingActionOf = (config: NodeData): string => (typeof config.action === 'string' ? config.action.trim() : '');

/** The exits the server gave the picked action, saved with the pick; an unpicked step has the one Next exit, as on the server. */
export function onboardingExitsOf(config: NodeData): string[] {
  const exits = Array.isArray(config.exits) ? config.exits.filter((exit): exit is string => typeof exit === 'string' && exit !== '') : [];
  return onboardingActionOf(config) && exits.length > 0 ? exits : ['next'];
}

/** The option the server offers for this action, if any. */
export const onboardingOptionOf = (options: readonly OnboardingActionOption[] | undefined, action: string): OnboardingActionOption | undefined =>
  (options ?? []).find((option) => option.action === action);

/** The exits the server offers for an action — what a pick saves on the step; none for an action it does not offer. */
export const offeredExitsOf = (options: readonly OnboardingActionOption[] | undefined, action: string): string[] => [...(onboardingOptionOf(options, action)?.exits ?? [])];
