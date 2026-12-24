import { describe, expect, it } from 'vitest';
import {
  LEARNING_COMMENT_MAX,
  LEARNING_COMMENT_REASON_MAX,
  LEARNING_VIDEO_LIMITS,
  learningVideoMessages,
  makeLearningCommentRemovalSchema,
  makeLearningCommentSchema,
  makeLearningVideoSchema,
  type LearningVideoValues,
} from '../src/schemas';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key}:${JSON.stringify(options.vars)}` : key);

const schema = makeLearningVideoSchema(learningVideoMessages(t));

const valid: LearningVideoValues = {
  title: 'Calling a lead',
  description: 'Find the lead, then press Call.',
  portal: 'crm',
  playlist: 'A: Portal and MCP track',
  sort_order: 3,
  language: 'en',
  pair_key: 'CRM-001',
  status: 'DRAFT',
  video_url: 'https://ik.imagekit.io/duncit/support/tutorials/crm-001.mp4',
  thumbnail_url: 'https://ik.imagekit.io/duncit/support/tutorials/crm-001.jpg',
  duration_sec: 120,
  size_bytes: 1048576,
  chapters: [
    { start_sec: 0, title: 'Find the lead' },
    { start_sec: 60, title: 'Place the call' },
  ],
};

const issuesOf = (values: unknown) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}:${issue.message}`);
};

describe('learningVideoMessages', () => {
  it('names every limit in its sentence', () => {
    const messages = learningVideoMessages(t);
    expect(messages.titleTooLong).toBe(`learning.uploads.errTitleMax:{"max":${LEARNING_VIDEO_LIMITS.titleMax}}`);
    expect(messages.chaptersTooMany).toBe(`learning.uploads.errChaptersMax:{"max":${LEARNING_VIDEO_LIMITS.chaptersMax}}`);
    expect(messages.orderInvalid).toBe(`learning.uploads.errOrder:{"max":${LEARNING_VIDEO_LIMITS.sortOrderMax}}`);
    expect(messages.videoRequired).toBe('learning.uploads.errVideo');
  });
});

describe('makeLearningVideoSchema', () => {
  it('accepts a complete video and trims the words', () => {
    expect(issuesOf(valid)).toEqual([]);
    const result = schema.safeParse({ ...valid, title: '  Calling a lead  ', playlist: ' Track ' });
    expect(result.success && [result.data.title, result.data.playlist]).toEqual(['Calling a lead', 'Track']);
  });

  it('accepts a video with no thumbnail, no playlist, no pair key and no chapters', () => {
    expect(issuesOf({ ...valid, thumbnail_url: '', playlist: '', pair_key: '', chapters: [], description: '' })).toEqual([]);
  });

  it('asks for a title and a video, and caps the words', () => {
    expect(issuesOf({ ...valid, title: ' ', video_url: '' })).toEqual([
      'title:learning.uploads.errTitle',
      'video_url:learning.uploads.errVideo',
    ]);
    expect(issuesOf({ ...valid, title: 'a'.repeat(121), description: 'b'.repeat(1001), playlist: 'c'.repeat(121) })).toEqual([
      'title:learning.uploads.errTitleMax:{"max":120}',
      'description:learning.uploads.errDescriptionMax:{"max":1000}',
      'playlist:learning.uploads.errPlaylistMax:{"max":120}',
    ]);
  });

  it('refuses a portal it does not know', () => {
    expect(issuesOf({ ...valid, portal: 'hr' })).toEqual(['portal:learning.uploads.errPortal']);
  });

  it('takes an order from 0 to 9999 only, as a number or its text', () => {
    for (const order of [-1, 10000, 1.5, 'ten']) {
      expect(issuesOf({ ...valid, sort_order: order })).toEqual(['sort_order:learning.uploads.errOrder:{"max":9999}']);
    }
    const result = schema.safeParse({ ...valid, sort_order: '7' });
    expect(result.success && result.data.sort_order).toBe(7);
  });

  it('keeps a pair key short and free of spaces', () => {
    expect(issuesOf({ ...valid, pair_key: 'CRM 001' })).toEqual(['pair_key:learning.uploads.errPairKeySpace']);
    expect(issuesOf({ ...valid, pair_key: 'K'.repeat(61) })).toEqual(['pair_key:learning.uploads.errPairKeyMax:{"max":60}']);
  });

  it('wants secure links for the video and the thumbnail', () => {
    expect(issuesOf({ ...valid, video_url: 'http://example.com/a.mp4' })).toEqual(['video_url:learning.uploads.errVideoLink']);
    expect(issuesOf({ ...valid, thumbnail_url: '/relative.jpg' })).toEqual(['thumbnail_url:learning.uploads.errThumbnailLink']);
  });

  it('allows at most 30 chapters, each titled', () => {
    const many = Array.from({ length: 31 }, (_, index) => ({ start_sec: index, title: `Part ${index}` }));
    expect(issuesOf({ ...valid, duration_sec: 600, chapters: many })).toEqual(['chapters:learning.uploads.errChaptersMax:{"max":30}']);
    expect(issuesOf({ ...valid, chapters: [{ start_sec: 0, title: '  ' }] })).toEqual(['chapters.0.title:learning.uploads.errChapterTitle']);
    expect(issuesOf({ ...valid, chapters: [{ start_sec: 0, title: 'x'.repeat(121) }] })).toEqual([
      'chapters.0.title:learning.uploads.errChapterTitleMax:{"max":120}',
    ]);
  });

  it('wants whole, non-negative chapter starts', () => {
    expect(issuesOf({ ...valid, chapters: [{ start_sec: -1, title: 'A' }] })).toEqual(['chapters.0.start_sec:learning.uploads.errChapterStart']);
    expect(issuesOf({ ...valid, chapters: [{ start_sec: 1.5, title: 'A' }] })).toEqual(['chapters.0.start_sec:learning.uploads.errChapterStart']);
    expect(issuesOf({ ...valid, chapters: [{ start_sec: '5', title: 'A' }] })).toEqual(['chapters.0.start_sec:learning.uploads.errChapterStart']);
  });

  it('keeps chapters in order and inside the video', () => {
    expect(
      issuesOf({ ...valid, chapters: [{ start_sec: 30, title: 'B' }, { start_sec: 30, title: 'C' }] }),
    ).toEqual(['chapters.1.start_sec:learning.uploads.errChapterOrder']);
    expect(
      issuesOf({ ...valid, chapters: [{ start_sec: 30, title: 'B' }, { start_sec: 10, title: 'C' }] }),
    ).toEqual(['chapters.1.start_sec:learning.uploads.errChapterOrder']);
    expect(issuesOf({ ...valid, chapters: [{ start_sec: 0, title: 'A' }, { start_sec: 120, title: 'B' }] })).toEqual([
      'chapters.1.start_sec:learning.uploads.errChapterEnd',
    ]);
  });

  it('cannot judge a chapter against a length it does not know yet', () => {
    expect(issuesOf({ ...valid, duration_sec: 0, chapters: [{ start_sec: 9000, title: 'Late' }] })).toEqual([]);
  });
});

describe('makeLearningCommentSchema', () => {
  const comment = makeLearningCommentSchema(t);
  const outcome = (text: string) => {
    const result = comment.safeParse({ text });
    return result.success ? result.data.text : result.error.issues.map((issue) => issue.message);
  };

  it('takes 1 to 1000 characters and trims them', () => {
    expect(outcome('  Great video  ')).toBe('Great video');
    expect(outcome('a'.repeat(LEARNING_COMMENT_MAX))).toHaveLength(LEARNING_COMMENT_MAX);
  });

  it('refuses an empty comment and one past 1000 characters', () => {
    expect(outcome('   ')).toEqual(['learning.comments.errRequired']);
    expect(outcome('a'.repeat(LEARNING_COMMENT_MAX + 1))).toEqual([`learning.comments.errTooLong:{"max":${LEARNING_COMMENT_MAX}}`]);
  });
});

describe('makeLearningCommentRemovalSchema', () => {
  const removal = makeLearningCommentRemovalSchema(t);

  it('treats the reason as optional but short', () => {
    expect(removal.safeParse({ reason: '' }).success).toBe(true);
    expect(removal.safeParse({ reason: 'Off topic' }).success).toBe(true);
    const long = removal.safeParse({ reason: 'r'.repeat(LEARNING_COMMENT_REASON_MAX + 1) });
    expect(long.success).toBe(false);
    expect(!long.success && long.error.issues[0]?.message).toBe(`learning.comments.errReasonTooLong:{"max":${LEARNING_COMMENT_REASON_MAX}}`);
  });
});
