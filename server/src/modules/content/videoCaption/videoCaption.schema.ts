export const videoCaptionTypeDefs = /* GraphQL */ `
  "The video a caption track belongs to: a Learning (its id) or an app page's promo video (the app id)."
  enum VideoCaptionOwner {
    TUTORIAL
    APP_PROMO
  }

  enum VideoCaptionStatus {
    "Being made by Speech Intelligence and AI translation."
    PENDING
    READY
    "The automatic run failed; error says why. Staff can write the cues by hand or regenerate."
    FAILED
  }

  enum VideoCaptionSource {
    "Made automatically (transcribed or translated)."
    AUTO
    "Written or corrected by a person; an automatic run for the same video never overwrites it."
    EDITED
  }

  "One subtitle line, shown from start_ms up to end_ms."
  type VideoCaptionCue {
    start_ms: Int!
    end_ms: Int!
    text: String!
  }

  "A video's subtitles in one language."
  type VideoCaptionTrack {
    language: TutorialLanguage!
    status: VideoCaptionStatus!
    source: VideoCaptionSource!
    cues: [VideoCaptionCue!]!
    error: String
    updated_at: String
  }

  input VideoCaptionCueInput {
    "Whole milliseconds from the start of the video, 0 or more."
    start_ms: Int!
    "After start_ms, and no later than the next cue's start."
    end_ms: Int!
    "1 to 200 characters."
    text: String!
  }

  extend type Query {
    """
    A video's subtitle tracks, English first. Anyone may read the finished
    (READY) tracks of a published Learning or a published app page; the staff
    who edit the video see every track in every status.
    """
    videoCaptions(owner_kind: VideoCaptionOwner!, owner_id: ID!): [VideoCaptionTrack!]!
  }

  extend type Mutation {
    """
    Replace one language's subtitles with cues written by hand (in time order,
    not overlapping, at most 2000). The track becomes READY and EDITED, and is
    kept when the same video is captioned automatically again.
    """
    saveVideoCaptions(
      owner_kind: VideoCaptionOwner!
      owner_id: ID!
      language: TutorialLanguage!
      cues: [VideoCaptionCueInput!]!
    ): VideoCaptionTrack!
    """
    Make a video's subtitles again from the video itself: both languages go
    PENDING and replace hand-written ones once the new run finishes.
    """
    regenerateVideoCaptions(owner_kind: VideoCaptionOwner!, owner_id: ID!): [VideoCaptionTrack!]!
  }
`;
