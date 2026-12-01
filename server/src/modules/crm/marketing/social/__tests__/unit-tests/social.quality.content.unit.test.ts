/**
 * A post as the quality check reads it: what a score is tied to, the facts the
 * AI is given, and the pictures it is shown.
 */
import { isBlank, judgedHash, plannedContent, publishedContent, qualityFacts, qualityImages, type QualityContent } from '../../social.quality.content';

const IMAGE = 'https://ik.imagekit.io/duncit/run.jpg';
const PARAMETERS = ['A strong hook', 'A clear call to action'];

const content = (over: Partial<QualityContent> = {}): QualityContent => ({
  platforms: ['INSTAGRAM', 'X'],
  text: 'Run club this Sunday',
  captions: [{ platform: 'X', text: 'Run with us' }],
  media: [{ url: IMAGE, type: 'IMAGE' }],
  post_type: 'FEED',
  first_comment: '',
  ...over,
});

describe('what a score is tied to', () => {
  it('is the same for the same post, whichever order its networks are in', () => {
    expect(judgedHash(content({ platforms: ['X', 'INSTAGRAM'] }), PARAMETERS)).toBe(judgedHash(content(), PARAMETERS));
  });

  it('changes with the words, the captions, the media, the type, the first comment, the networks and the parameters', () => {
    const base = judgedHash(content(), PARAMETERS);
    const changed = [
      judgedHash(content({ text: 'Run club on Monday' }), PARAMETERS),
      judgedHash(content({ captions: [] }), PARAMETERS),
      judgedHash(content({ media: [] }), PARAMETERS),
      judgedHash(content({ post_type: 'STORY' }), PARAMETERS),
      judgedHash(content({ first_comment: '#run' }), PARAMETERS),
      judgedHash(content({ platforms: ['X'] }), PARAMETERS),
      judgedHash(content(), ['A strong hook']),
    ];
    expect(new Set([base, ...changed]).size).toBe(changed.length + 1);
  });
});

describe('the facts the AI is given', () => {
  it('lays out the networks, the media as measured, the words with their length and each caption', () => {
    const facts = qualityFacts(
      content({
        media: [
          { url: IMAGE, type: 'IMAGE', width: 1080, height: 1350 },
          { url: 'https://ik.imagekit.io/duncit/run.mp4', type: 'VIDEO', duration_s: 12.4 },
        ],
        first_comment: 'See you there',
      })
    );
    expect(facts.split('\n')).toEqual([
      'Networks: INSTAGRAM, X',
      'Shown as: FEED',
      'Media: image, 1080x1350; video, 12 seconds',
      'Text (20 characters): """Run club this Sunday"""',
      'Own caption for X (11 characters): """Run with us"""',
      'First comment on Instagram: """See you there"""',
    ]);
  });

  it('counts an emoji as one character, and says when there is no network or media yet', () => {
    const facts = qualityFacts(content({ platforms: [], text: '🐾🐾', captions: [], media: [] }));
    expect(facts).toBe('Networks: not chosen yet\nShown as: FEED\nMedia: none\nText (2 characters): """🐾🐾"""');
  });
});

describe('the pictures it is shown', () => {
  it('are at most three of our own, and never a video or somebody else’s file', () => {
    const images = qualityImages(
      content({
        media: [
          { url: 'https://example.com/theirs.jpg', type: 'IMAGE' },
          { url: 'https://ik.imagekit.io/duncit/clip.mp4', type: 'VIDEO' },
          ...['a', 'b', 'c', 'd'].map((name) => ({ url: `https://ik.imagekit.io/duncit/${name}.jpg`, type: 'IMAGE' as const })),
        ],
      })
    );
    expect(images).toHaveLength(3);
    expect(images.every((url) => url.includes('ik.imagekit.io/duncit/'))).toBe(true);
    expect(images.join(' ')).not.toContain('theirs');
    expect(images.join(' ')).not.toContain('clip');
  });
});

describe('a stored post as content', () => {
  it('reads a Duncit post, each network once', () => {
    expect(
      plannedContent({
        text: 'Hello',
        media: [{ url: IMAGE, type: 'IMAGE' }],
        targets: [{ platform: 'X' }, { platform: 'X' }, { platform: 'LINKEDIN' }],
        captions: [{ platform: 'X', text: 'Hi' }],
        post_type: 'REEL',
        first_comment: '#hi',
      })
    ).toEqual({
      platforms: ['X', 'LINKEDIN'],
      text: 'Hello',
      captions: [{ platform: 'X', text: 'Hi' }],
      media: [{ url: IMAGE, type: 'IMAGE' }],
      post_type: 'REEL',
      first_comment: '#hi',
    });
  });

  it('reads one stored before carousels and options, and an empty one', () => {
    expect(plannedContent({ media_url: IMAGE, media_type: 'VIDEO' }).media).toEqual([{ url: IMAGE, type: 'VIDEO' }]);
    expect(plannedContent({ media_url: IMAGE, media: [] }).media).toEqual([{ url: IMAGE, type: 'IMAGE' }]);
    expect(plannedContent({})).toEqual({ platforms: [], text: '', captions: [], media: [], post_type: 'FEED', first_comment: '' });
  });

  it('reads a post read back from a network', () => {
    expect(publishedContent({ platform: 'X', text: 'Out', media_url: IMAGE })).toMatchObject({ platforms: ['X'], text: 'Out', media: [{ url: IMAGE, type: 'IMAGE' }] });
    expect(publishedContent({ platform: 'X' })).toMatchObject({ text: '', media: [] });
  });

  it('is blank with no words and no media', () => {
    expect(isBlank(content({ text: '  ', media: [] }))).toBe(true);
    expect(isBlank(content({ text: '', media: [{ url: IMAGE, type: 'IMAGE' }] }))).toBe(false);
    expect(isBlank(content({ media: [] }))).toBe(false);
  });
});
