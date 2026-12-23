import { createLogger } from '@duncit/logs';
import { playerKeyAction, type PlayerKeyAction } from '@duncit/utils';
import type { KeyboardEvent } from 'react';

/** `configureLogs` stamps the console's key on every row, so one logger serves every console that plays Learnings. */
export const LEARNING_LOGGER = createLogger('portal');

/** The page every Learning log row is filed under. */
export const LEARNING_LOG_PAGE = 'LearningPage';

/** A failure's message for the log: never the whole object, which may carry request details. */
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** What the player does for each shortcut it supports; a key it leaves out does nothing. */
export type LearningKeyActions = Partial<Record<PlayerKeyAction, () => void>>;

/**
 * The player's keyboard shortcuts (the shared map in @duncit/utils). Only a key
 * pressed on the player itself counts: Space on a focused button is that
 * button's click, not a second play/pause.
 */
export const learningKeyHandler = (actions: LearningKeyActions) => (event: KeyboardEvent<HTMLElement>) => {
  if (event.target !== event.currentTarget) return;
  const action = playerKeyAction(event.key);
  const run = action ? actions[action] : undefined;
  if (!run) return;
  event.preventDefault();
  run();
};
