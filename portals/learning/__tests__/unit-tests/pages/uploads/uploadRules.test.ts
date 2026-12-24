import { describe, expect, it } from 'vitest';
import {
  extensionOf,
  imageFileProblem,
  maxVideoMb,
  messageOf,
  videoFileProblem,
  videoHint,
} from '../../../../src/pages/uploads/uploadRules';

const MB = 1024 * 1024;
const t = (key: string, options?: { vars?: Record<string, string | number> }) => `${key}|${JSON.stringify(options?.vars ?? {})}`;
const file = (name: string, type: string, size: number) => ({ name, type, size });

describe('extensionOf', () => {
  it('lower-cases the part after the last dot', () => {
    expect(extensionOf('Lesson.MP4')).toBe('mp4');
    expect(extensionOf('a.b.webm')).toBe('webm');
  });

  it('is empty for a name with no dot', () => {
    expect(extensionOf('lesson')).toBe('');
  });
});

describe('the video limits', () => {
  it('rounds the byte limit to whole megabytes', () => {
    expect(maxVideoMb({ maxVideoBytes: 500 * MB })).toBe(500);
    expect(maxVideoMb({ maxVideoBytes: 2.4 * MB })).toBe(2);
  });

  it('hints at the formats the admin allowed, dots and case ignored', () => {
    expect(videoHint({ maxVideoBytes: 100 * MB, allowedVideoFormats: ['.MP4', 'webm'] }, t)).toBe('learning.uploads.videoHintAllowed|{"formats":"mp4, webm","mb":100}');
  });

  it('hints at the size alone when no formats are listed', () => {
    expect(videoHint({ maxVideoBytes: 100 * MB }, t)).toBe('learning.uploads.videoHintSize|{"mb":100}');
    expect(videoHint({ maxVideoBytes: 100 * MB, allowedVideoFormats: [] }, t)).toBe('learning.uploads.videoHintSize|{"mb":100}');
  });
});

describe('videoFileProblem', () => {
  const caps = { maxVideoBytes: 10 * MB, allowedVideoFormats: ['mp4', 'webm'] };

  it('accepts an allowed video within the limit, even exactly at it', () => {
    expect(videoFileProblem(file('a.mp4', 'video/mp4', 1), caps, t)).toBeNull();
    expect(videoFileProblem(file('a.webm', 'video/webm', 10 * MB), caps, t)).toBeNull();
  });

  it('refuses a file that is not a video and names the allowed formats', () => {
    expect(videoFileProblem(file('notes.pdf', 'application/pdf', 1), caps, t)).toBe('learning.uploads.errFormat|{"ext":"pdf","formats":"mp4, webm"}');
  });

  it('refuses a video in a format the admin did not list', () => {
    expect(videoFileProblem(file('a.mov', 'video/quicktime', 1), caps, t)).toBe('learning.uploads.errFormat|{"ext":"mov","formats":"mp4, webm"}');
  });

  it('says "video" when no list is set, and shows the MIME type of a file with no extension', () => {
    expect(videoFileProblem(file('clip', 'text/plain', 1), { maxVideoBytes: MB }, t)).toBe('learning.uploads.errFormat|{"ext":"text/plain","formats":"video"}');
  });

  it('shows a question mark when the file has neither extension nor type', () => {
    expect(videoFileProblem(file('clip', '', 1), { maxVideoBytes: MB }, t)).toBe('learning.uploads.errFormat|{"ext":"?","formats":"video"}');
  });

  it('refuses a video over the limit with its size and the limit', () => {
    const message = videoFileProblem(file('a.mp4', 'video/mp4', 10 * MB + 1), caps, t);
    expect(message).toContain('learning.uploads.errSize');
    expect(message).toContain('"mb":10');
  });
});

describe('imageFileProblem', () => {
  const caps = { maxImageBytes: 2 * MB };

  it('accepts an image within the limit', () => {
    expect(imageFileProblem({ type: 'image/png', size: 2 * MB }, caps, t)).toBeNull();
  });

  it('refuses a non-image and an image over the limit with the same sentence', () => {
    expect(imageFileProblem({ type: 'video/mp4', size: 1 }, caps, t)).toBe('learning.uploads.errImage|{"mb":2}');
    expect(imageFileProblem({ type: 'image/png', size: 2 * MB + 1 }, caps, t)).toBe('learning.uploads.errImage|{"mb":2}');
  });
});

describe('messageOf', () => {
  it('keeps an error\'s message and stringifies anything else', () => {
    expect(messageOf(new Error('boom'))).toBe('boom');
    expect(messageOf('plain')).toBe('plain');
  });
});
