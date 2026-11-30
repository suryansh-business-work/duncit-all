/** Which surface a request came from, and how long that attribution lasts. */
import { currentEmailSource, surfaceFromOrigin, withEmailSource } from '../../emailLog.service';

const SERVER = { source: 'SERVER', detail: '' };

describe('surfaceFromOrigin', () => {
  it.each([
    ['ANDROID', 'android'],
    ['IOS', 'ios'],
  ])('reads a store build on %s, which sends no origin, as the native app', (platform, detail) => {
    expect(surfaceFromOrigin(undefined, platform)).toEqual({ source: 'NATIVE', detail });
    expect(surfaceFromOrigin(null, platform)).toEqual({ source: 'NATIVE', detail });
    expect(surfaceFromOrigin('', platform)).toEqual({ source: 'NATIVE', detail });
  });

  it.each([undefined, null, '', 'WEB', 'android', 'WINDOWS'])('reads no origin with the platform %s as the server', (platform) => {
    expect(surfaceFromOrigin(undefined, platform)).toEqual(SERVER);
  });

  it('believes the origin over the platform: a browser names its own surface', () => {
    expect(surfaceFromOrigin('https://mweb.duncit.com', 'ANDROID')).toEqual({ source: 'MWEB', detail: 'mweb.duncit.com' });
    expect(surfaceFromOrigin('https://native.duncit.com', 'IOS')).toEqual({ source: 'NATIVE', detail: 'native.duncit.com' });
  });

  it.each([
    ['https://duncit.com', 'WEBSITE', 'duncit.com'],
    ['https://www.duncit.com', 'WEBSITE', 'www.duncit.com'],
    ['https://partners.duncit.com', 'WEBSITE', 'partners'],
    ['https://partners-app.duncit.com', 'PORTAL', 'partners-app'],
    ['https://communications.duncit.com', 'PORTAL', 'communications'],
    ['https://crm.duncit.com', 'CRM', 'crm'],
    ['http://localhost:2003', 'SERVER', 'localhost'],
    ['https://evil-duncit.example', 'SERVER', 'evil-duncit.example'],
  ])('reads %s as %s', (origin, source, detail) => {
    expect(surfaceFromOrigin(origin)).toEqual({ source, detail });
  });

  it('does not let a malformed origin be rescued by a platform', () => {
    expect(surfaceFromOrigin('not a url', 'ANDROID')).toEqual(SERVER);
  });
});

describe('withEmailSource', () => {
  it('attributes everything inside it, and nothing after', async () => {
    const surface = { source: 'NATIVE', detail: 'ios' } as const;
    const inside = await withEmailSource(surface, async () => {
      await Promise.resolve();
      return currentEmailSource();
    });
    expect(inside).toEqual(surface);
    expect(currentEmailSource()).toEqual(SERVER);
  });
});
