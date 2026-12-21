import { describe, expect, it } from 'vitest';
import type { TutorialSettings } from '@duncit/gql-types';
import { blankTutorialValues, toTutorialFormValues, toTutorialInput, tutorialSchema, type TutorialFormValues } from './tutorial.types';

const t = (key: string, options?: { vars?: Record<string, string | number> }) => (options?.vars ? `${key} ${Object.values(options.vars).join(' ')}` : key);

const settings = (over: Partial<TutorialSettings> = {}): TutorialSettings => ({
  video_storage: 'AUTO',
  max_video_mb: 100,
  effective_max_video_mb: 100,
  allowed_video_formats: ['mp4'],
  min_duration_sec: 10,
  max_duration_sec: 180,
  require_vertical: false,
  require_thumbnail: false,
  require_description: false,
  allow_comments: true,
  allow_share: true,
  allow_download: false,
  allow_save: true,
  allow_rating: true,
  allow_report: true,
  show_insights: true,
  updated_at: '2026-12-01T10:00:00.000Z',
  ...over,
});

const valid: TutorialFormValues = { ...blankTutorialValues('joining', ['venue']), title: 'Join a pod', video_url: 'https://ik.imagekit.io/a.mp4', duration_sec: 60 };

const refused = (values: TutorialFormValues, schema = tutorialSchema(t)) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('tutorialSchema', () => {
  it('accepts a titled video under a topic', () => {
    expect(refused(valid)).toEqual([]);
  });

  it('asks for the title, the topic and the video, and caps the words', () => {
    expect(refused({ ...valid, title: ' ', topic: '', video_url: '' })).toEqual([
      'title: support.tutorials.errTitle',
      'topic: support.tutorials.errTopic',
      'video_url: support.tutorials.errVideo',
    ]);
    expect(refused({ ...valid, title: 'a'.repeat(121), description: 'b'.repeat(1001) })).toEqual([
      'title: support.tutorials.errTitleMax 120',
      'description: support.tutorials.errDescriptionMax 1000',
    ]);
  });

  it('takes an order from 0 to 9999 only', () => {
    for (const order of [-1, 10000, 1.5, 'ten']) expect(refused({ ...valid, sort_order: order })).toEqual(['sort_order: support.tutorials.errOrder']);
    expect(tutorialSchema(t).parse({ ...valid, sort_order: '7' }).sort_order).toBe(7);
  });

  it('lists each app page once', () => {
    expect(tutorialSchema(t).parse({ ...valid, apps: ['venue', 'host', 'venue'] }).apps).toEqual(['venue', 'host']);
  });

  it('applies Learnings › Settings: required thumbnail and description, and the length limits', () => {
    const strict = tutorialSchema(t, settings({ require_thumbnail: true, require_description: true }));
    expect(refused(valid, strict)).toEqual(['thumbnail_url: support.tutorials.errThumbnail', 'description: support.tutorials.errDescription']);
    const limits = tutorialSchema(t, settings());
    expect(refused({ ...valid, duration_sec: 5 }, limits)).toEqual(['video_url: support.tutorials.errTooShort 0:10']);
    expect(refused({ ...valid, duration_sec: 200 }, limits)).toEqual(['video_url: support.tutorials.errTooLong 3:00']);
    expect(refused({ ...valid, duration_sec: 0 }, limits)).toEqual([]);
  });

  it('takes the same recording in the other language, and only as long as the main video', () => {
    const hindi = (duration_sec: number) => ({ ...valid, audio_versions: [{ language: 'hi' as const, video_url: 'https://ik.imagekit.io/hi.mp4', duration_sec }] });
    for (const seconds of [0, 58, 62]) expect(refused(hindi(seconds))).toEqual([]);
    expect(refused(hindi(63))).toEqual(['audio_versions: support.tutorials.errAudioLength support.tutorials.languageHindi 2']);
    expect(refused({ ...hindi(60), audio_versions: [{ language: 'hi', video_url: ' ', duration_sec: 0 }] })).toHaveLength(1);
  });

  it('does not send a version in the language of the main video', () => {
    const version = { language: 'hi' as const, video_url: 'https://ik.imagekit.io/hi.mp4', duration_sec: 300 };
    expect(tutorialSchema(t).parse({ ...valid, language: 'hi', audio_versions: [version] }).audio_versions).toEqual([]);
  });

  it('never re-judges the length of the video already saved', () => {
    expect(refused({ ...valid, duration_sec: 500 }, tutorialSchema(t, settings(), valid.video_url))).toEqual([]);
  });
});

describe('the values the editor opens with and sends', () => {
  it('starts a new one as an English draft under the given topic and apps', () => {
    expect(blankTutorialValues()).toMatchObject({ topic: '', apps: [], language: 'en', status: 'DRAFT', sort_order: 0 });
    expect(blankTutorialValues('joining', ['host']).apps).toEqual(['host']);
  });

  it('round-trips a saved Learning into the input the server takes', () => {
    const row = {
      title: 'Join',
      description: 'Two taps',
      topic: 'joining',
      language: 'hi' as const,
      status: 'PUBLISHED' as const,
      video_url: 'https://ik.imagekit.io/a.mp4',
      audio_versions: [{ language: 'en' as const, video_url: 'https://ik.imagekit.io/en.mp4', duration_sec: 61 }],
      thumbnail_url: '',
      duration_sec: 60,
      sort_order: 3,
      apps: ['duncit'],
    };
    const [english] = row.audio_versions;
    const values = toTutorialFormValues({ ...row, audio_versions: [{ __typename: 'TutorialAudioVersion', ...english } as typeof english] });
    expect(values).toEqual(row);
    expect(toTutorialInput(tutorialSchema(t).parse(values))).toEqual(row);
  });
});
