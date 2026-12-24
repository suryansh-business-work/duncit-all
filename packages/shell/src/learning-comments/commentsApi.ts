import type { ThreadState } from './thread';
import type { LearningCommentItem } from './types';

/** What the comment list hands every comment in it: the thread, what a person may do, and how. */
export interface CommentsApi {
  thread: ThreadState;
  canModerate: boolean;
  /** The linked comment that was found, so it is highlighted and scrolled to. */
  focused: string;
  loadMore: (key: string) => void;
  /** Reads a branch's first page (again). */
  retry: (key: string) => Promise<void>;
  toggleReplies: (key: string) => void;
  actions: {
    post: (text: string, parentId: string | null) => Promise<boolean>;
    edit: (comment: LearningCommentItem, text: string) => Promise<boolean>;
    like: (comment: LearningCommentItem) => Promise<void>;
    share: (comment: LearningCommentItem) => Promise<void>;
    removeMine: (comment: LearningCommentItem) => Promise<void>;
    moderate: (comment: LearningCommentItem, reason: string) => Promise<boolean>;
  };
}
