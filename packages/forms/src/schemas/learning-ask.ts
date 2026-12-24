import { z } from 'zod';
import type { Translate } from './translate';

/**
 * Learning › Ask AI: the question box. The server (`learningAsk.validator.ts`)
 * and the `learning` MCP connector apply the same limits, so a limit lives
 * here once.
 */

/** A question: at least this many characters... */
export const LEARNING_ASK_MIN = 3;
/** ...and at most this many. */
export const LEARNING_ASK_MAX = 1000;

/** One question to ask about the videos: 3 to 1000 characters, trimmed. */
export const makeLearningAskSchema = (t: Translate) =>
  z.object({
    question: z
      .string()
      .trim()
      .min(1, t('learning.ask.errRequired'))
      .min(LEARNING_ASK_MIN, t('learning.ask.errTooShort', { vars: { min: LEARNING_ASK_MIN } }))
      .max(LEARNING_ASK_MAX, t('learning.ask.errTooLong', { vars: { max: LEARNING_ASK_MAX } })),
  });

export type LearningAskValues = z.input<ReturnType<typeof makeLearningAskSchema>>;
