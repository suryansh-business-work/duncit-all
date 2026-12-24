import { LEARNING_ASK_MAX, LEARNING_ASK_MIN, makeLearningAskSchema, type LearningAskValues } from '@duncit/forms/schemas';

/** A question is one box of text; the rules (3..1000 characters, trimmed) are the server's and the MCP's. */
export { LEARNING_ASK_MAX, LEARNING_ASK_MIN, makeLearningAskSchema };

export type AskFormValues = LearningAskValues;

/** A box that starts empty. */
export const blankQuestion = (): AskFormValues => ({ question: '' });
