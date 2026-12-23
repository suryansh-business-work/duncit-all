import { logs } from '@duncit/logs';
import { playerKeyAction, type PartnerStudioMode, type PlayerKeyAction } from '@duncit/utils';
import type { KeyboardEvent } from 'react';

export const LEARNING_LOGGER = logs.portal['partners-app'];

/** A failure's message for the log: never the whole object, which may carry request details. */
export const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * The duncit.com/apps id each studio's Learnings are listed under — what
 * Support ticks in a Learning's `apps` and the `tutorials(app:)` filter reads.
 */
export const STUDIO_LEARNING_APP: Readonly<Record<PartnerStudioMode, string>> = {
  VENUE: 'venue',
  HOST: 'host',
  CLUB: 'club',
  ECOMM: 'brand',
};

/** The query param the studio tabs keep their choice in (`/learning?studio=venue`). */
export const LEARNING_STUDIO_PARAM = 'studio';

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
