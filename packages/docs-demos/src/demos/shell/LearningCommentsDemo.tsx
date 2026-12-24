import { MockedProvider } from '@apollo/client/testing/react';
import { ConfirmProvider, NotifyProvider } from '@duncit/dialogs';
import { LearningComments, LearningEngagementBar, type LearningCommentItem } from '@duncit/shell';
import { defineDemo } from '../../types';
import { DEMO_VIDEO_ID, commentRow, learningCommentsMocks } from './learningCommentsDemoData';

export interface LearningCommentsMock {
  /** Top-level comments, newest first. */
  comments: LearningCommentItem[];
  /** Replies to the first comment, oldest first. */
  replies: LearningCommentItem[];
  /** Show "Remove as moderator" on other people's comments. */
  canModerate: boolean;
}

export const LEARNING_COMMENTS_MOCK: LearningCommentsMock = {
  canModerate: true,
  comments: [
    commentRow('c1', { text: 'The Lead Quality Score part finally made it click for me.', author_name: 'Riya Sharma', like_count: 4, reply_count: 2 }),
    commentRow('c2', { text: 'Is the Hindi version the same length?', author_name: 'You', mine: true }),
  ],
  replies: [
    commentRow('r1', { parent_id: 'c1', depth: 1, text: 'Same here, the example at 2:10 helped.', author_name: 'Arjun Mehta' }),
    commentRow('r2', { parent_id: 'c1', depth: 1, text: 'Agreed. I rewatched it twice.', author_name: 'Neha Kapoor', liked_by_me: true, like_count: 1 }),
  ],
};

export const learningCommentsDemo = defineDemo<LearningCommentsMock>({
  id: 'learning-comments',
  title: 'Learning comments: replies to depth 2, likes, shares, moderation, and the like / save / share bar',
  note:
    "LearningComments and LearningEngagementBar over a mocked server. Write a comment, open Riya's replies, like and share a comment, delete your own, and with canModerate on remove someone else's with a reason. Set comments to an empty list to see the empty state.",
  mock: LEARNING_COMMENTS_MOCK,
  render: (mock) => {
    const total = mock.comments.length + mock.replies.length;
    return (
      <MockedProvider mocks={learningCommentsMocks(mock.comments, mock.replies)}>
        <NotifyProvider>
          <ConfirmProvider>
            <LearningEngagementBar
              video={{ id: DEMO_VIDEO_ID, like_count: 12, liked_by_me: false, save_count: 3, saved_by_me: false, share_count: 2, download_count: 1, comment_count: total }}
            />
            <LearningComments tutorialId={DEMO_VIDEO_ID} canModerate={mock.canModerate} commentCount={total} />
          </ConfirmProvider>
        </NotifyProvider>
      </MockedProvider>
    );
  },
});
