/**
 * Reading which pod a pasted text names: an id, a pod short id, a page link
 * on any host (only read, never fetched), or a short link code. Text that
 * names no pod is null, never a guess.
 */
import { parsePodLink } from '../../podBanner.link';

const ID = '665f1c2ab3d4e5f6a7b8c9d0';

describe('parsePodLink', () => {
  it('reads a 24-character id, lower-cased', () => {
    expect(parsePodLink(` ${ID.toUpperCase()} `)).toEqual({ by: 'id', value: ID });
  });

  it('reads a bare word as a token (a pod short id, or else a short-link code)', () => {
    expect(parsePodLink('jam-night-x7')).toEqual({ by: 'token', value: 'jam-night-x7' });
    expect(parsePodLink('aB3xY9Zq')).toEqual({ by: 'token', value: 'aB3xY9Zq' });
  });

  it.each([
    ['https://mweb.duncit.com/club/pickle-club/pod/Jam-Night-X7', 'jam-night-x7'],
    ['https://mweb.duncit.com/pod/jam-night-x7?utm_source=x#top', 'jam-night-x7'],
    ['mweb.duncit.com/club/pickle-club/pod/jam-night-x7/', 'jam-night-x7'],
    ['http://localhost:2003/club/c/pod/jam%2Dnight', 'jam-night'],
  ])('reads the pod short id out of the page link %s', (link, podId) => {
    expect(parsePodLink(link)).toEqual({ by: 'pod_id', value: podId });
  });

  it('reads a page link that carries the id itself', () => {
    expect(parsePodLink(`https://mweb.duncit.com/pod/${ID}`)).toEqual({ by: 'id', value: ID });
  });

  it('reads a short link as its code, case kept', () => {
    expect(parsePodLink('https://duncit.com/aB3xY9Zq')).toEqual({ by: 'code', value: 'aB3xY9Zq' });
    expect(parsePodLink('duncit.com/aB3xY9Zq')).toEqual({ by: 'code', value: 'aB3xY9Zq' });
  });

  it.each(['', '   ', 'https://duncit.com/', 'https://duncit.com/club/pickle-club', 'https://duncit.com/a/b/c', 'two words here', 'https://duncit.com/%E0%A4%A', 'https://duncit.com/pod/', 'x'])(
    'names no pod in %p',
    (text) => {
      expect(parsePodLink(text)).toBeNull();
    }
  );
});
