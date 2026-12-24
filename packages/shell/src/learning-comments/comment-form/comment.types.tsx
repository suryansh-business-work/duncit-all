import { LEARNING_COMMENT_MAX, makeLearningCommentSchema, type LearningCommentValues } from '@duncit/forms/schemas';

/** A comment or a reply is one box of text; the rules (1..1000 characters, trimmed) are the server's and the MCP's. */
export { LEARNING_COMMENT_MAX, makeLearningCommentSchema };

export type CommentFormValues = LearningCommentValues;

/** A box that starts empty, or with text to edit (or an "@name " to reply with). */
export const blankComment = (text = ''): CommentFormValues => ({ text });
