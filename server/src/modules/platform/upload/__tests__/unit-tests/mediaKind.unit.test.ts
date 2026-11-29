import { extensionForMime, extensionOf, mediaKindOf, mimeFromFileName, recordedMimeType } from '../../mediaKind';

describe('mediaKind', () => {
  it('reads the extension, lower-case, only when the name ends with one', () => {
    expect(extensionOf('Clip.MP4')).toBe('mp4');
    expect(extensionOf('archive.tar.gz')).toBe('gz');
    expect(extensionOf('README')).toBe('');
    expect(extensionOf('')).toBe('');
  });

  it('names the type a file is served as, from its extension', () => {
    expect(mimeFromFileName('a.jpeg')).toBe('image/jpeg');
    expect(mimeFromFileName('a.mov')).toBe('video/quicktime');
    expect(mimeFromFileName('a.mp3')).toBe('audio/mpeg');
    expect(mimeFromFileName('a.unknown')).toBe('');
  });

  it('gives a type its stored extension, ignoring parameters and unknown types', () => {
    expect(extensionForMime('image/jpeg')).toBe('jpg');
    expect(extensionForMime('video/mpeg; codecs=x')).toBe('mpeg');
    expect(extensionForMime('application/zip')).toBe('zip');
    expect(extensionForMime('application/x-unheard-of')).toBe('');
    expect(extensionForMime('')).toBe('');
  });

  it('records the specific type sent, else the one the name implies, else octet-stream', () => {
    expect(recordedMimeType('image/png; charset=binary', 'a.jpg')).toBe('image/png');
    expect(recordedMimeType('application/octet-stream', 'a.mp4')).toBe('video/mp4');
    expect(recordedMimeType(null, 'a.pdf')).toBe('application/pdf');
    expect(recordedMimeType('', 'blob')).toBe('application/octet-stream');
    expect(recordedMimeType('application/octet-stream', 'blob')).toBe('application/octet-stream');
  });

  it('sorts every file into one of the six kinds', () => {
    expect(mediaKindOf('image/webp', 'a.webp')).toBe('IMAGE');
    expect(mediaKindOf('', 'a.mkv')).toBe('VIDEO');
    expect(mediaKindOf('audio/wav', 'a')).toBe('AUDIO');
    expect(mediaKindOf('', 'brief.docx')).toBe('DOCUMENT');
    expect(mediaKindOf('text/csv', 'x')).toBe('DOCUMENT');
    expect(mediaKindOf('application/octet-stream', 'app.aab')).toBe('ARCHIVE');
    expect(mediaKindOf('application/zip', 'x')).toBe('ARCHIVE');
    expect(mediaKindOf('application/json', 'data.json')).toBe('OTHER');
  });
});
