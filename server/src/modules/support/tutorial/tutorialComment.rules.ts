import { GraphQLError } from 'graphql';
import { HTML_TAG_IN_TEXT } from '@utils/regex';
import { TUTORIAL_COMMENT_MAX, TUTORIAL_COMMENT_REASON_MAX } from './tutorial.validator';

/** Comments per page, and the most a caller may ask for. */
export const COMMENT_PAGE_SIZE = 20;
export const COMMENT_MAX_PAGE_SIZE = 50;

/** The order a page of comments comes in. */
export type TutorialCommentSort = 'TOP' | 'NEWEST' | 'OLDEST';

/** A refusal the caller can show next to the field: BAD_USER_INPUT with the message in `errors`. */
const refuse = (message: string) =>
  new GraphQLError(message, { extensions: { code: 'BAD_USER_INPUT', errors: [message] } });

/** The caller may read the comment but not do this to it. */
export const forbidden = (message: string) => new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } });

/** What a comment or reply says as it is stored: trimmed, 1..{@link TUTORIAL_COMMENT_MAX} characters, plain text. */
export function commentText(raw: string | null | undefined): string {
  const text = (raw ?? '').trim();
  if (!text) throw refuse('Write a comment first');
  if (text.length > TUTORIAL_COMMENT_MAX) throw refuse(`Keep comments under ${TUTORIAL_COMMENT_MAX} characters`);
  if (HTML_TAG_IN_TEXT.test(text)) throw refuse('Comments are plain text: remove the HTML tags');
  return text;
}

/** The reason a moderator gives for removing a comment; may be left out. */
export function removalReason(raw: string | null | undefined): string {
  const reason = (raw ?? '').trim();
  if (reason.length > TUTORIAL_COMMENT_REASON_MAX) throw refuse(`Keep the reason under ${TUTORIAL_COMMENT_REASON_MAX} characters`);
  return reason;
}

/** A reply to a reply starts with the name of the person it answers; one that already does is left alone. */
export function withMention(text: string, name: string): string {
  const tag = `@${name.trim()}`;
  if (tag === '@' || text.startsWith(tag)) return text;
  return `${tag} ${text}`;
}

const SORTS: Record<TutorialCommentSort, Record<string, 1 | -1>> = {
  TOP: { like_count: -1, created_at: -1, _id: -1 },
  NEWEST: { created_at: -1, _id: -1 },
  OLDEST: { created_at: 1, _id: 1 },
};

/** The Mongo sort for a page; left out, newest first as before replies existed. */
export const sortFor = (sort: TutorialCommentSort | null | undefined): Record<string, 1 | -1> => SORTS[sort ?? 'NEWEST'];
