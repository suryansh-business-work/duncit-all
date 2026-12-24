import { COMMENT_MAX_PAGE_SIZE } from '@modules/support/tutorial/tutorialComment.rules';
import { TUTORIAL_COMMENT_MAX as MAX, TUTORIAL_COMMENT_REASON_MAX as REASON_MAX } from '@modules/support/tutorial/tutorial.validator';
import type { FieldDocs } from '../field-docs';

/** Learning › a video’s comments: the thread, replies, likes, shares, edits and the moderators’ remove. */

const VIDEO = 'The Learning video’s id, from staffLearnings or tutorials.';
const COMMENT = 'The comment’s id, from tutorialComments.';
const WHO = 'Only people who may watch the video can do this: a staff-only video is open to the staff of its portal alone.';
const TEXT = {
  text: `What it says: plain text, no HTML tags, 1 to ${MAX} characters. Use the user’s own words; never write it for them.`,
  minLength: 1,
  maxLength: MAX,
};

export const TUTORIAL_COMMENT_DOCS: FieldDocs = {
  'QUERY:tutorialComments': {
    summary: `One level of a Learning video’s comment thread: the top-level comments, or the replies of one comment. Each row says who wrote it, its likes, shares and reply count, whether the signed-in person liked or wrote it, whether it was edited, and whether it was removed (a removed one has no text but keeps its replies). ${WHO}`,
    args: {
      tutorial_id: VIDEO,
      parent_id: 'Left out: the top-level comments. A comment’s id: the replies under it (replies nest two levels deep).',
      sort: 'TOP is the most liked first, NEWEST (the default) the latest first, OLDEST the earliest first.',
      page: { text: 'Page number, from 1.', minimum: 1 },
      page_size: { text: `Rows per page, 1 to ${COMMENT_MAX_PAGE_SIZE}. Left out, 20.`, minimum: 1, maximum: COMMENT_MAX_PAGE_SIZE },
    },
  },
  'MUTATION:addTutorialComment': {
    summary: `Writes a comment under a Learning video, or a reply when parent_id is given. A reply to a reply starts with the name of the person it answers. ${WHO}`,
    args: {
      tutorial_id: VIDEO,
      text: TEXT,
      parent_id: 'The comment this answers, from tutorialComments. Left out: a new top-level comment.',
    },
  },
  'MUTATION:editTutorialComment': {
    summary: 'Rewrites the signed-in person’s own comment or reply; the text is marked as edited. Nobody can edit another person’s comment.',
    args: { comment_id: COMMENT, text: TEXT },
  },
  'MUTATION:toggleTutorialCommentLike': {
    summary: 'Likes a comment, or takes the like back when there already is one. Answers whether it is liked now and the new like count.',
    args: { comment_id: COMMENT },
  },
  'MUTATION:recordTutorialCommentShare': {
    summary: 'Records that the signed-in person shared a comment’s link (…/watch/<video id>?c=<comment id>); counted once a day per person.',
    args: { comment_id: COMMENT },
  },
  'MUTATION:deleteMyTutorialComment': {
    summary: 'Takes the signed-in person’s own comment down. When it has replies it stays as “removed” (no text) so the replies keep their place. False when none of theirs was on show.',
    args: { comment_id: COMMENT },
  },
  'MUTATION:removeTutorialComment': {
    summary: 'Moderators only (Learning manager, Support, platform admin): takes anyone’s comment down and keeps who did it and why. A Learning manager can moderate staff-only videos only. False when it was already down.',
    args: { comment_id: COMMENT, reason: { text: 'Why it is being removed; saved with the comment. Ask the user; may be left out.', maxLength: REASON_MAX } },
  },
};
