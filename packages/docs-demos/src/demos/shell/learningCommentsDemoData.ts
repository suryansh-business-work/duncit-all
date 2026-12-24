import type { MockedResponse } from '@apollo/client/testing';
import {
  ADD_LEARNING_COMMENT,
  LEARNING_COMMENT_LIST,
  RECORD_LEARNING_COMMENT_SHARE,
  RECORD_ENGAGEMENT_SHARE,
  TOGGLE_ENGAGEMENT_LIKE,
  TOGGLE_ENGAGEMENT_SAVE,
  TOGGLE_LEARNING_COMMENT_LIKE,
  type LearningCommentItem,
} from '@duncit/shell';

export const DEMO_VIDEO_ID = '6763a1f0c2b4e91d3a5f0a11';

/** A comment with every field the thread reads; `over` changes what a row needs. */
export const commentRow = (id: string, over: Partial<LearningCommentItem> = {}): LearningCommentItem => ({
  id,
  tutorial_id: DEMO_VIDEO_ID,
  parent_id: null,
  depth: 0,
  text: '',
  reply_count: 0,
  like_count: 0,
  share_count: 0,
  liked_by_me: false,
  mine: false,
  edited: false,
  removed: false,
  author_name: 'Colleague',
  author_avatar: null,
  created_at: new Date(Date.now() - 5 * 60_000).toISOString(),
  updated_at: new Date(Date.now() - 5 * 60_000).toISOString(),
  ...over,
});

/** The row as the GraphQL wire carries it. */
export const wire = (row: LearningCommentItem) => ({ __typename: 'TutorialComment', ...row });

/** A `tutorialComments` answer holding one page. */
export const pageOf = (rows: LearningCommentItem[]) => ({
  tutorialComments: { __typename: 'TutorialCommentPage', rows: rows.map(wire), total: rows.length, page: 1, page_size: 20, has_more: false },
});

const forever = Number.POSITIVE_INFINITY;

/**
 * Answers every operation the thread and the bar send: the top level and the
 * replies from the given rows, a posted comment back as the person's own, and a
 * like that flips each time it is pressed.
 */
export function learningCommentsMocks(comments: LearningCommentItem[], replies: LearningCommentItem[]): MockedResponse[] {
  const liked = new Set<string>(replies.filter((row) => row.liked_by_me).map((row) => row.id));
  const flip = (id: string) => {
    const on = !liked.has(id);
    if (on) liked.add(id);
    else liked.delete(id);
    return on;
  };
  return [
    { request: { query: LEARNING_COMMENT_LIST, variables: (v) => v.parent_id === null }, result: () => ({ data: pageOf(comments) }), maxUsageCount: forever },
    { request: { query: LEARNING_COMMENT_LIST, variables: (v) => v.parent_id !== null }, result: () => ({ data: pageOf(replies) }), maxUsageCount: forever },
    {
      request: { query: ADD_LEARNING_COMMENT, variables: () => true },
      result: (v) => ({ data: { addTutorialComment: wire(commentRow('posted', { text: String(v.text), author_name: 'You', mine: true, parent_id: (v.parent_id as string | null) ?? null })) } }),
      maxUsageCount: forever,
    },
    {
      request: { query: TOGGLE_LEARNING_COMMENT_LIKE, variables: () => true },
      result: (v) => {
        const on = flip(String(v.comment_id));
        return { data: { toggleTutorialCommentLike: { __typename: 'TutorialCommentLikeResult', comment_id: String(v.comment_id), liked: on, like_count: on ? 5 : 4 } } };
      },
      maxUsageCount: forever,
    },
    { request: { query: RECORD_LEARNING_COMMENT_SHARE, variables: () => true }, result: { data: { recordTutorialCommentShare: { __typename: 'TutorialActivityResult', tutorial_id: DEMO_VIDEO_ID, count: 1 } } }, maxUsageCount: forever },
    { request: { query: TOGGLE_ENGAGEMENT_LIKE, variables: () => true }, result: { data: { toggleTutorialLike: { __typename: 'TutorialLikeResult', tutorial_id: DEMO_VIDEO_ID, liked: true, like_count: 13 } } }, maxUsageCount: forever },
    { request: { query: TOGGLE_ENGAGEMENT_SAVE, variables: () => true }, result: { data: { toggleTutorialSave: { __typename: 'TutorialSaveResult', tutorial_id: DEMO_VIDEO_ID, saved: true, save_count: 4 } } }, maxUsageCount: forever },
    { request: { query: RECORD_ENGAGEMENT_SHARE, variables: () => true }, result: { data: { recordTutorialShare: { __typename: 'TutorialActivityResult', tutorial_id: DEMO_VIDEO_ID, count: 3 } } }, maxUsageCount: forever },
  ];
}
