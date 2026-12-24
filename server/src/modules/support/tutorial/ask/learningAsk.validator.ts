import { z } from 'zod';
import { filled, lowercase, matches, maxLen, minLen, obj, shape, str, trim } from '@utils/zod-fields';
import { STAFF_LEARNING_PORTALS } from '../tutorial.audience';
import { ASK_LANGUAGES, QUESTION_MAX, QUESTION_MIN } from './learningAsk.constants';

/** A Mongo ObjectId as the clients send it. */
const OBJECT_ID = /^[a-f\d]{24}$/i;

/** A field the form leaves empty is a field it did not send. */
const blankIsNothing = (value: unknown) => (value === '' ? undefined : value);

const optionalId = (what: string) =>
  str(z.string().check(matches(OBJECT_ID, `${what} is not a valid id`)).nullable().optional(), { transforms: [trim, blankIsNothing] });

/**
 * One question to Ask AI. The same limits the screen's form shows (the shared
 * rules in @duncit/forms/schemas mirror these). Whether the person may watch the
 * portal or video named is decided by the service, which knows their roles.
 */
export const learningAskInputSchema = obj(
  shape({
    question: str(
      z
        .string()
        .check(
          filled('Type your question'),
          minLen(QUESTION_MIN, `The question must be at least ${QUESTION_MIN} characters`),
          maxLen(QUESTION_MAX, `The question must be at most ${QUESTION_MAX} characters`)
        ),
      { required: 'Type your question', transforms: [trim] }
    ),
    portal: str(z.enum(STAFF_LEARNING_PORTALS).nullable().optional(), { oneOf: STAFF_LEARNING_PORTALS, transforms: [trim, lowercase, blankIsNothing] }),
    tutorial_id: optionalId('tutorial_id'),
    language: str(z.enum(ASK_LANGUAGES).nullable().optional(), { oneOf: ASK_LANGUAGES, transforms: [trim, lowercase, blankIsNothing] }),
    thread_id: optionalId('thread_id'),
  })
);

export type LearningAskInput = z.infer<typeof learningAskInputSchema>;

/** Which thread a read or a clear is about. */
export const learningAskThreadSchema = obj(
  shape({
    thread_id: optionalId('thread_id'),
    portal: str(z.enum(STAFF_LEARNING_PORTALS).nullable().optional(), { oneOf: STAFF_LEARNING_PORTALS, transforms: [trim, lowercase, blankIsNothing] }),
    tutorial_id: optionalId('tutorial_id'),
  })
);

export type LearningAskThreadArgs = z.infer<typeof learningAskThreadSchema>;

export const learningAskClearSchema = obj(
  shape({
    thread_id: str(z.string().check(matches(OBJECT_ID, 'thread_id is not a valid id')), { required: 'Say which chat to clear', transforms: [trim] }),
  })
);
