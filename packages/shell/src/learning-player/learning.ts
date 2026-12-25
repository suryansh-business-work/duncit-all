import { createLogger } from '@duncit/logs';
import { firstGraphQLError, playerKeyAction, type PlayerKeyAction } from '@duncit/utils';
import type { KeyboardEvent } from 'react';

/** `configureLogs` stamps the console's key on every row, so one logger serves every console that plays Learnings. */
export const LEARNING_LOGGER = createLogger('portal');

/** The page every Learning log row is filed under. */
export const LEARNING_LOG_PAGE = 'LearningPage';

/** A failure's message for the log: never the whole object, which may carry request details. */
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Why the server refuses a download, by its code, in the viewer's words. */
const DOWNLOAD_REFUSALS: Record<string, string> = {
  DOWNLOADS_OFF: 'learning.player.download.off',
  FILE_NOT_DOWNLOADABLE: 'learning.player.download.notDownloadable',
  NOT_FOUND: 'learning.player.download.notPublished',
};

/** The translation key that says why a download failed; `fallback` when the server gave no reason. */
export const downloadFailureKey = (error: unknown, fallback = 'learning.player.download.failed'): string =>
  DOWNLOAD_REFUSALS[String(firstGraphQLError(error)?.extensions?.code)] ?? fallback;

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
