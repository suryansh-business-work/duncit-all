import { forgetOwnMediaOrigins, rememberOwnMediaOrigin } from '@utils/url';
import { downloadLink, downloadName } from '../../tutorialReaction.service';
import { tutorialImage } from '../../tutorial.card';
import { extensionOf } from '../../tutorial.rules';
import { effectiveMaxVideoMb } from '../../tutorialSettings.service';

describe('downloadLink', () => {
  afterEach(() => forgetOwnMediaOrigins());

  it('asks ImageKit for the stored file as an attachment', () => {
    const link = new URL(downloadLink('https://ik.imagekit.io/duncit/a.mp4?updatedAt=1'));
    expect(link.searchParams.get('ik-attachment')).toBe('true');
    expect(link.searchParams.get('tr')).toBe('orig-true');
    expect(link.searchParams.get('updatedAt')).toBe('1');
  });

  it('asks our own media store with the parameter nginx reads', () => {
    rememberOwnMediaOrigin('https://server.duncit.test');
    const link = new URL(downloadLink('https://server.duncit.test/media/a.mp4'));
    expect(link.searchParams.get('download')).toBe('1');
    expect(link.searchParams.has('ik-attachment')).toBe(false);
  });
});

describe('downloadName', () => {
  it('keeps letters and digits of any script and the stored extension', () => {
    expect(downloadName('Join a pod: step 1/2', 'https://x.test/a.webm')).toBe('Join-a-pod-step-1-2.webm');
    expect(downloadName('पॉड से जुड़ें', 'https://x.test/a.mp4')).toBe('पॉड-से-जुड़ें.mp4'.normalize('NFKD'));
  });

  it('falls back to a plain name and mp4', () => {
    expect(downloadName('***', 'https://x.test/video')).toBe('duncit-learning.mp4');
  });
});

describe('extensionOf', () => {
  it.each([
    ['https://x.test/a/b.MP4?x=1', 'mp4'],
    ['https://x.test/a.b/video', ''],
    ['https://x.test/', ''],
  ])('%s → "%s"', (link, expected) => {
    expect(extensionOf(link)).toBe(expected);
  });
});

describe('tutorialImage', () => {
  it('prefers the chosen cover, then a still from ImageKit, then nothing', () => {
    expect(tutorialImage('https://x.test/c.jpg', 'https://ik.imagekit.io/d/a.mp4')).toBe('https://x.test/c.jpg');
    expect(tutorialImage('', 'https://ik.imagekit.io/d/a.mp4?u=1')).toBe('https://ik.imagekit.io/d/a.mp4/ik-thumbnail.jpg');
    expect(tutorialImage(undefined, 'https://notimagekit.io/a.mp4')).toBe('');
  });
});

describe('effectiveMaxVideoMb', () => {
  it('is the desk\'s own cap, never above ImageKit\'s when videos are kept there', () => {
    expect(effectiveMaxVideoMb('AUTO', 100)).toBe(100);
    expect(effectiveMaxVideoMb('VPS', 300)).toBe(300);
    expect(effectiveMaxVideoMb('IMAGEKIT', 100)).toBe(20);
    expect(effectiveMaxVideoMb('IMAGEKIT', 12)).toBe(12);
  });
});
