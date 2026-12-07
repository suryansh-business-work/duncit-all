import type { OpenAiTaskKey } from '@modules/ai/openaiUsage/openaiUsage.tasks';
import { ONBOARDING_QUESTION_ROLES } from '@modules/survey/onboardingQuestion.model';

/**
 * The bots the Ask Bot list offers.
 *
 * Identity and wiring only. The name, the blurb, the greeting and the starter
 * questions are the console's localized copy under `shell.askBot.bots.<key>`
 * (rule 38) — a bot whose name lived here would be English in every language.
 */
export interface BotDefinition {
  key: string;
  /** A name the shell's AppIcon resolves. */
  icon: string;
  /** The system prompt in the AI Prompt Library this bot thinks with. */
  prompt_key: string;
  /** The OpenAI task it spends under — and the AI Features switch that turns it off. */
  task: OpenAiTaskKey;
  /**
   * Who may see and ask it. Omitted means every signed-in console user. A bot
   * that answers from internal knowledge names its team here, and the server
   * refuses everyone else — hiding the row alone would not stop a direct call.
   */
  roles?: readonly string[];
}

export const ASK_BOTS: readonly BotDefinition[] = [
  { key: 'navigation', icon: 'hub', prompt_key: 'askbot.navigation', task: 'askbot.navigation' },
  {
    key: 'onboarding',
    icon: 'quiz',
    prompt_key: 'askbot.onboarding',
    task: 'askbot.onboarding',
    // Answers from the Onboarding portal's internal questions and answers —
    // the same pair that may read and edit them.
    roles: ONBOARDING_QUESTION_ROLES,
  },
];

export const BOT_BY_KEY: ReadonlyMap<string, BotDefinition> = new Map(
  ASK_BOTS.map((bot) => [bot.key, bot])
);

/** Whether someone holding `roles` may see and ask `bot`. */
export const canUseBot = (bot: BotDefinition, roles: readonly string[]): boolean =>
  !bot.roles || roles.some((role) => bot.roles?.includes(role));
