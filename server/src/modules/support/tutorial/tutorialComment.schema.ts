export const tutorialCommentTypeDefs = /* GraphQL */ `
  "The order a page of comments comes in."
  enum TutorialCommentSort {
    "Most liked first."
    TOP
    NEWEST
    OLDEST
  }

  extend type TutorialComment {
    "The comment this answers; null for a top-level comment."
    parent_id: ID
    "0 a comment, 1 a reply, 2 a reply to a reply. A reply to a depth-2 comment is stored beside it, starting with the name it answers."
    depth: Int!
    "Replies on show under this comment."
    reply_count: Int!
    like_count: Int!
    share_count: Int!
    liked_by_me: Boolean!
    "The signed-in member wrote it (and it is not removed), so may edit or delete it."
    mine: Boolean!
    "The author changed the text after posting it."
    edited: Boolean!
    "Its author or a moderator took it down. The text is empty and the replies stay."
    removed: Boolean!
    "The author's name; empty for a removed comment."
    author_name: String!
    author_avatar: String
    updated_at: String!
  }

  type TutorialCommentLikeResult {
    comment_id: ID!
    tutorial_id: ID!
    liked: Boolean!
    like_count: Int!
  }

  extend type Mutation {
    "The author rewrites their own comment (1 to 1000 characters, plain text)."
    editTutorialComment(comment_id: ID!, text: String!): TutorialComment!
    "Like the comment, or take the like back. The count moves only when a like was really added or removed."
    toggleTutorialCommentLike(comment_id: ID!): TutorialCommentLikeResult!
    "The member shared the comment's link (…/watch/<video>?c=<comment id>). Counted once a day per member; count is the comment's total shares."
    recordTutorialCommentShare(comment_id: ID!): TutorialActivityResult!
    "A moderator (Learning manager, Support, platform admin) takes any comment down, with a reason. A comment that has replies stays as removed."
    removeTutorialComment(comment_id: ID!, reason: String): Boolean!
  }
`;
